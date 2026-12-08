import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AlertRule,
  EarlyMomentumPreset,
  FilterPreset,
  MarketCapThresholds,
  TriggeredAlert,
  UserSession,
  Watchlist,
} from '../src/types/market.ts';

export interface PriceSnapshot {
  id: string;
  cmc_coin_id: number;
  symbol: string;
  price_usd: number;
  market_cap: number;
  volume_24h: number;
  timestamp: string; // UTC ISO string
  timestamp_ms: number;
  data_source: 'coinmarketcap';
}

export interface StoredUserRecord {
  userId: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: string;
}

export interface UserStateData {
  watchlists: Watchlist[];
  alerts: AlertRule[];
  triggeredAlerts: TriggeredAlert[];
  presets: FilterPreset[];
  earlyPresets?: EarlyMomentumPreset[];
  capThresholds: MarketCapThresholds;
}

interface PersistedDatabase {
  snapshots: PriceSnapshot[];
  users: StoredUserRecord[];
  userStates: Record<string, UserStateData>;
  anonymousAlerts: AlertRule[];
  anonymousTriggeredAlerts: TriggeredAlert[];
}

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : process.env.VERCEL
  ? path.join('/tmp', 'coinpulse-data')
  : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'coinpulse-db.json');

const DEFAULT_CAP_THRESHOLDS: MarketCapThresholds = {
  microMax: 50_000_000,
  smallMax: 500_000_000,
  midMax: 10_000_000_000,
};

function createDefaultUserState(): UserStateData {
  return {
    watchlists: [
      {
        id: 'default-watchlist',
        name: 'Core Momentum Watchlist',
        coinIds: [1, 1027, 5426, 5805, 1975],
        createdAt: new Date().toISOString(),
      },
    ],
    alerts: [],
    triggeredAlerts: [],
    presets: [],
    earlyPresets: [],
    capThresholds: { ...DEFAULT_CAP_THRESHOLDS },
  };
}

class CoinPulseStorage {
  private db: PersistedDatabase;
  // Indexed by `${data_source}:${cmc_coin_id}` sorted ascending by timestamp_ms
  private snapshotIndex = new Map<string, PriceSnapshot[]>();
  private writeTimer: ReturnType<typeof setTimeout> | null = null;
  private retentionHours: number;

  constructor() {
    const parsedRetention = Number(process.env.SNAPSHOT_RETENTION_HOURS || '720');
    this.retentionHours = Number.isFinite(parsedRetention) && parsedRetention > 0 ? parsedRetention : 720;
    this.db = this.loadFromDisk();
    this.rebuildIndex();
  }

  private loadFromDisk(): PersistedDatabase {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
        return {
          snapshots: Array.isArray(parsed.snapshots)
            ? parsed.snapshots.filter((s) => s && (s as { data_source?: string }).data_source === 'coinmarketcap')
            : [],
          users: Array.isArray(parsed.users) ? parsed.users : [],
          userStates: parsed.userStates && typeof parsed.userStates === 'object' ? parsed.userStates : {},
          anonymousAlerts: Array.isArray(parsed.anonymousAlerts) ? parsed.anonymousAlerts : [],
          anonymousTriggeredAlerts: Array.isArray(parsed.anonymousTriggeredAlerts)
            ? parsed.anonymousTriggeredAlerts
            : [],
        };
      }
    } catch (error) {
      console.error('Failed to load CoinPulse database, initializing clean store:', error);
    }
    return {
      snapshots: [],
      users: [],
      userStates: {},
      anonymousAlerts: [],
      anonymousTriggeredAlerts: [],
    };
  }

  private schedulePersist() {
    if (this.writeTimer) return;
    this.writeTimer = setTimeout(() => {
      this.writeTimer = null;
      this.persistNow();
    }, 1500);
  }

  public persistNow() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpPath = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.db), 'utf8');
      fs.renameSync(tmpPath, DB_FILE);
    } catch (error) {
      console.error('Failed to persist CoinPulse database:', error);
    }
  }

  private indexKey(source: PriceSnapshot['data_source'], coinId: number): string {
    return `${source}:${coinId}`;
  }

  private rebuildIndex() {
    this.snapshotIndex.clear();
    for (const snap of this.db.snapshots) {
      const key = this.indexKey(snap.data_source, snap.cmc_coin_id);
      let list = this.snapshotIndex.get(key);
      if (!list) {
        list = [];
        this.snapshotIndex.set(key, list);
      }
      list.push(snap);
    }
    for (const list of this.snapshotIndex.values()) {
      list.sort((a, b) => a.timestamp_ms - b.timestamp_ms);
    }
  }

  public insertSnapshots(items: Omit<PriceSnapshot, 'id' | 'timestamp_ms'>[]): number {
    if (items.length === 0) return 0;
    const cutoffMs = Date.now() - this.retentionHours * 3600 * 1000;
    let added = 0;

    for (const item of items) {
      const tsMs = Date.parse(item.timestamp);
      if (!Number.isFinite(tsMs) || item.price_usd <= 0) continue;
      const snap: PriceSnapshot = {
        ...item,
        id: `${item.data_source}-${item.cmc_coin_id}-${tsMs}`,
        timestamp_ms: tsMs,
      };
      const key = this.indexKey(snap.data_source, snap.cmc_coin_id);
      let list = this.snapshotIndex.get(key);
      if (!list) {
        list = [];
        this.snapshotIndex.set(key, list);
      }
      // Avoid duplicate timestamp within 15 seconds for same coin/source
      const last = list[list.length - 1];
      if (last && Math.abs(last.timestamp_ms - tsMs) < 15_000) {
        continue;
      }
      list.push(snap);
      this.db.snapshots.push(snap);
      added++;
    }

    // Apply retention policy
    if (this.db.snapshots.length > 0 && this.db.snapshots[0].timestamp_ms < cutoffMs) {
      this.db.snapshots = this.db.snapshots.filter((s) => s.timestamp_ms >= cutoffMs);
      this.rebuildIndex();
    }

    if (added > 0) {
      this.schedulePersist();
    }
    return added;
  }

  public clearSnapshotsBySource(source: PriceSnapshot['data_source']) {
    this.db.snapshots = this.db.snapshots.filter((s) => s.data_source !== source);
    this.rebuildIndex();
    this.persistNow();
  }

  public seedHistoricalSnapshots(items: Omit<PriceSnapshot, 'id' | 'timestamp_ms'>[]) {
    for (const item of items) {
      const tsMs = Date.parse(item.timestamp);
      if (!Number.isFinite(tsMs) || item.price_usd <= 0) continue;
      const snap: PriceSnapshot = {
        ...item,
        id: `${item.data_source}-${item.cmc_coin_id}-${tsMs}`,
        timestamp_ms: tsMs,
      };
      this.db.snapshots.push(snap);
    }
    this.rebuildIndex();
    this.persistNow();
  }

  public getSnapshotCount(source?: PriceSnapshot['data_source'], coinId?: number): number {
    if (source && typeof coinId === 'number') {
      return this.snapshotIndex.get(this.indexKey(source, coinId))?.length ?? 0;
    }
    if (source) {
      let total = 0;
      for (const [k, list] of this.snapshotIndex.entries()) {
        if (k.startsWith(`${source}:`)) total += list.length;
      }
      return total;
    }
    return this.db.snapshots.length;
  }

  public getCoinSnapshots(
    source: PriceSnapshot['data_source'],
    coinId: number,
    sinceMs?: number
  ): PriceSnapshot[] {
    const list = this.snapshotIndex.get(this.indexKey(source, coinId)) || [];
    if (!sinceMs) return list;
    return list.filter((s) => s.timestamp_ms >= sinceMs);
  }

  /**
   * Binary search for the closest snapshot to targetMs within maxToleranceMs.
   * Returns null if no valid snapshot exists within tolerance (never fabricates data).
   */
  public findClosestSnapshot(
    source: PriceSnapshot['data_source'],
    coinId: number,
    targetMs: number,
    maxToleranceMs: number
  ): PriceSnapshot | null {
    const list = this.snapshotIndex.get(this.indexKey(source, coinId));
    if (!list || list.length === 0) return null;

    let lo = 0;
    let hi = list.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].timestamp_ms < targetMs) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    let best: PriceSnapshot | null = null;
    let bestDiff = Infinity;

    for (const idx of [lo - 1, lo, lo + 1]) {
      if (idx >= 0 && idx < list.length) {
        const candidate = list[idx];
        const diff = Math.abs(candidate.timestamp_ms - targetMs);
        if (diff <= maxToleranceMs && diff < bestDiff) {
          bestDiff = diff;
          best = candidate;
        }
      }
    }
    return best;
  }

  public getSnapshotStats() {
    let earliestMs = Infinity;
    let latestMs = 0;
    const sources = new Map<string, number>();
    for (const s of this.db.snapshots) {
      if (s.timestamp_ms < earliestMs) earliestMs = s.timestamp_ms;
      if (s.timestamp_ms > latestMs) latestMs = s.timestamp_ms;
      sources.set(s.data_source, (sources.get(s.data_source) || 0) + 1);
    }
    return {
      totalSnapshots: this.db.snapshots.length,
      retentionHours: this.retentionHours,
      earliestSnapshotAt: earliestMs < Infinity ? new Date(earliestMs).toISOString() : null,
      latestSnapshotAt: latestMs > 0 ? new Date(latestMs).toISOString() : null,
      bySource: Object.fromEntries(sources),
    };
  }

  // --- User Accounts & State Persistence ---
  private hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  private verifyPassword(password: string, stored: string): boolean {
    const [salt, hashHex] = stored.split(':');
    if (!salt || !hashHex) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const hashBuf = Buffer.from(hashHex, 'hex');
    if (derived.length !== hashBuf.length) return false;
    return crypto.timingSafeEqual(derived, hashBuf);
  }

  public registerUser(email: string, name: string, password: string): UserSession {
    const normalizedEmail = email.trim().toLowerCase();
    const existing = this.db.users.find((u) => u.email === normalizedEmail);
    if (existing) {
      throw new Error('An account with this email already exists.');
    }
    const userId = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const record: StoredUserRecord = {
      userId,
      email: normalizedEmail,
      name: name.trim() || normalizedEmail.split('@')[0],
      passwordHash: this.hashPassword(password),
      createdAt,
    };
    this.db.users.push(record);
    this.db.userStates[userId] = createDefaultUserState();
    this.persistNow();
    return {
      userId: record.userId,
      email: record.email,
      name: record.name,
      createdAt: record.createdAt,
    };
  }

  public authenticateUser(email: string, password: string): UserSession {
    const normalizedEmail = email.trim().toLowerCase();
    const record = this.db.users.find((u) => u.email === normalizedEmail);
    if (!record || !this.verifyPassword(password, record.passwordHash)) {
      throw new Error('Invalid email or password.');
    }
    return {
      userId: record.userId,
      email: record.email,
      name: record.name,
      createdAt: record.createdAt,
    };
  }

  public getUserById(userId: string): UserSession | null {
    const record = this.db.users.find((u) => u.userId === userId);
    if (!record) return null;
    return {
      userId: record.userId,
      email: record.email,
      name: record.name,
      createdAt: record.createdAt,
    };
  }

  public getUserState(userId: string): UserStateData {
    if (!this.db.userStates[userId]) {
      this.db.userStates[userId] = createDefaultUserState();
      this.schedulePersist();
    }
    return this.db.userStates[userId];
  }

  public saveUserState(userId: string, partial: Partial<UserStateData>): UserStateData {
    const current = this.getUserState(userId);
    const updated: UserStateData = {
      watchlists: partial.watchlists ?? current.watchlists,
      alerts: partial.alerts ?? current.alerts,
      triggeredAlerts: partial.triggeredAlerts ?? current.triggeredAlerts,
      presets: partial.presets ?? current.presets,
      earlyPresets: partial.earlyPresets ?? current.earlyPresets ?? [],
      capThresholds: partial.capThresholds ?? current.capThresholds,
    };
    this.db.userStates[userId] = updated;
    this.schedulePersist();
    return updated;
  }

  public getAnonymousAlerts(): { alerts: AlertRule[]; triggered: TriggeredAlert[] } {
    return {
      alerts: this.db.anonymousAlerts,
      triggered: this.db.anonymousTriggeredAlerts,
    };
  }

  public saveAnonymousAlerts(alerts: AlertRule[], triggered: TriggeredAlert[]) {
    this.db.anonymousAlerts = alerts;
    this.db.anonymousTriggeredAlerts = triggered.slice(0, 200);
    this.schedulePersist();
  }
}

export const storage = new CoinPulseStorage();
