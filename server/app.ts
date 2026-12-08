import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { cmcClient } from './cmcClient.ts';
import { marketEngine } from './snapshotEngine.ts';
import { storage } from './storage.ts';
import type {
  AccelerationFilters,
  AccelerationWindow,
  AlertRule,
  DataProvider,
  EarlyMomentumFilters,
  MarketCapThresholds,
  ScannerFilters,
  TimeframeKey,
  TriggeredAlert,
  UnusualVolumeFilters,
  VolumeWindow,
} from '../src/types/market.ts';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface AuthedRequest extends Request {
  userId?: string;
}

function signToken(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ userId, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { userId?: string };
    return parsed.userId || null;
  } catch {
    return null;
  }
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    const userId = verifyToken(auth.slice(7).trim());
    if (userId) req.userId = userId;
  }
  next();
}

function parseProvider(_raw: unknown): DataProvider {
  return 'coinmarketcap';
}

function parseTimeframe(raw: unknown): TimeframeKey {
  if (typeof raw === 'string' && raw.length > 0) return raw as TimeframeKey;
  return '24h';
}

function sendFeedError(res: Response, error: unknown, fallbackMsg: string, context: string) {
  const msg = error instanceof Error ? error.message : fallbackMsg;
  if (!cmcClient.isConfigured()) {
    return res.status(503).json({ error: msg, code: 'FEED_NOT_CONFIGURED' });
  }
  console.error(`${context}:`, error);
  return res.status(502).json({ error: msg, code: 'UPSTREAM_ERROR' });
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health & Status
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'coinpulse', timestamp: new Date().toISOString() });
  });

  app.get('/api/status', (req, res) => {
    const provider = parseProvider(req.query.provider);
    res.json(marketEngine.getStatus(provider));
  });

  // Dashboard Summary
  app.get('/api/dashboard', async (req, res) => {
    try {
      const provider = parseProvider(req.query.provider);
      const payload = await marketEngine.getDashboardPayload(provider);
      res.json(payload);
    } catch (error) {
      return sendFeedError(res, error, 'Failed to load dashboard market data', 'Dashboard error');
    }
  });

  // Global Search
  app.get('/api/search', async (req, res) => {
    try {
      const provider = parseProvider(req.query.provider);
      const q = String(req.query.q || '').trim().toLowerCase();
      const { coins } = await marketEngine.getEnrichedCoins(provider, '24h');
      const matches = q
        ? coins
            .filter(
              (c) =>
                c.name.toLowerCase().includes(q) ||
                c.symbol.toLowerCase().includes(q) ||
                String(c.id) === q
            )
            .slice(0, 12)
        : coins.slice(0, 8);
      res.json({ results: matches });
    } catch (error) {
      return sendFeedError(res, error, 'Search failed', 'Search error');
    }
  });

  // Server-side filtered & paginated scanner endpoint (Markets, Gainers, Losers)
  app.post('/api/scanner', async (req, res) => {
    try {
      const body = req.body as {
        provider?: DataProvider;
        mode?: 'markets' | 'gainers' | 'losers';
        filters?: Partial<ScannerFilters>;
        capThresholds?: MarketCapThresholds;
        page?: number;
        pageSize?: number;
      };
      const provider = parseProvider(body.provider);
      const mode = body.mode === 'gainers' || body.mode === 'losers' ? body.mode : 'markets';
      const timeframe = parseTimeframe(body.filters?.timeframe);
      const accelWindow: AccelerationWindow = body.filters?.accelWindow || '15m';
      const accelThr = Math.max(0.05, Number(body.filters?.minAccelerationPp ?? 0.5));
      const volumeWindow: VolumeWindow = body.filters?.volumeWindow || '1h';
      const page = Math.max(1, Number(body.page || 1));
      const pageSize = Math.min(250, Math.max(10, Number(body.pageSize || 50)));

      const { coins, dataMode, source } = await marketEngine.getEnrichedCoins(
        provider,
        timeframe,
        accelWindow,
        accelThr,
        volumeWindow,
        undefined,
        true,
        '15m'
      );
      const filtered = marketEngine.filterAndSortCoins(
        coins,
        body.filters || {},
        mode,
        body.capThresholds
      );

      const totalCount = filtered.length;
      const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
      const safePage = Math.min(page, totalPages);
      const start = (safePage - 1) * pageSize;
      const items = filtered.slice(start, start + pageSize);

      const dataSourceLabel = 'CoinPulse Market Engine';
      const dataQualityStatus =
        dataMode === 'stale'
          ? 'Stale'
          : dataMode === 'cached'
          ? 'Cached'
          : 'Live';

      res.json({
        items,
        totalCount,
        page: safePage,
        pageSize,
        totalPages,
        dataMode,
        source,
        dataSource: dataSourceLabel,
        dataQualityStatus,
        timeframe,
        lastUpdated: new Date().toISOString(),
      });
    } catch (error) {
      return sendFeedError(res, error, 'Scanner query failed', 'Scanner error');
    }
  });

  // Momentum Acceleration Detector Endpoint
  app.post('/api/acceleration', async (req, res) => {
    try {
      const body = req.body as {
        provider?: DataProvider;
        filters?: Partial<AccelerationFilters>;
        page?: number;
        pageSize?: number;
      };
      const provider = parseProvider(body.provider);
      const page = Math.max(1, Number(body.page || 1));
      const pageSize = Math.min(100, Math.max(5, Number(body.pageSize || 15)));

      const payload = await marketEngine.getAccelerationScanner(provider, body.filters || {});
      const totalPages = Math.max(1, Math.ceil(payload.items.length / pageSize));
      const safePage = Math.min(page, totalPages);
      const start = (safePage - 1) * pageSize;
      const items = payload.items.slice(start, start + pageSize);

      res.json({
        ...payload,
        items,
        page: safePage,
        pageSize,
        totalPages,
      });
    } catch (error) {
      return sendFeedError(res, error, 'Momentum acceleration scan failed', 'Acceleration scanner error');
    }
  });

  // Unusual Volume Detector Endpoint
  app.post('/api/volume-scanner', async (req, res) => {
    try {
      const body = req.body as {
        provider?: DataProvider;
        filters?: Partial<UnusualVolumeFilters>;
        page?: number;
        pageSize?: number;
      };
      const provider = parseProvider(body.provider);
      const page = Math.max(1, Number(body.page || 1));
      const pageSize = Math.min(100, Math.max(5, Number(body.pageSize || 15)));

      const payload = await marketEngine.getUnusualVolumeScanner(provider, body.filters || {});
      const totalPages = Math.max(1, Math.ceil(payload.items.length / pageSize));
      const safePage = Math.min(page, totalPages);
      const start = (safePage - 1) * pageSize;
      const items = payload.items.slice(start, start + pageSize);

      res.json({
        ...payload,
        items,
        page: safePage,
        pageSize,
        totalPages,
      });
    } catch (error) {
      return sendFeedError(res, error, 'Unusual volume scan failed', 'Volume scanner error');
    }
  });

  // Early Momentum Finder Endpoint
  app.post('/api/early-momentum', async (req, res) => {
    try {
      const body = req.body as {
        provider?: DataProvider;
        tab?: 'bullish' | 'bearish';
        filters?: Partial<EarlyMomentumFilters>;
        capThresholds?: MarketCapThresholds;
        page?: number;
        pageSize?: number;
      };
      const provider = parseProvider(body.provider);
      const tab = body.tab === 'bearish' ? 'bearish' : 'bullish';
      const page = Math.max(1, Number(body.page || 1));
      const pageSize = Math.min(250, Math.max(8, Number(body.pageSize || 50)));

      const payload = await marketEngine.getEarlyMomentumScanner(
        provider,
        tab,
        body.filters || {},
        body.capThresholds
      );
      const totalPages = Math.max(1, Math.ceil(payload.items.length / pageSize));
      const safePage = Math.min(page, totalPages);
      const start = (safePage - 1) * pageSize;
      const items = payload.items.slice(start, start + pageSize);

      res.json({
        ...payload,
        items,
        page: safePage,
        pageSize,
        totalPages,
      });
    } catch (error) {
      return sendFeedError(res, error, 'Early momentum scan failed', 'Early momentum scanner error');
    }
  });

  // Convenience GET /api/markets for watchlist or quick lookup by coin IDs
  app.get('/api/markets', async (req, res) => {
    try {
      const provider = parseProvider(req.query.provider);
      const timeframe = parseTimeframe(req.query.timeframe);
      const idsParam = String(req.query.ids || '').trim();
      const { coins, dataMode, source } = await marketEngine.getEnrichedCoins(provider, timeframe);

      let result = coins;
      if (idsParam) {
        const wantedIds = new Set(idsParam.split(',').map((s) => Number(s.trim())).filter(Number.isFinite));
        result = coins.filter((c) => wantedIds.has(c.id));
      }

      res.json({
        items: result,
        totalCount: result.length,
        dataMode,
        source,
        timeframe,
        lastUpdated: new Date().toISOString(),
      });
    } catch (error) {
      return sendFeedError(res, error, 'Failed to fetch markets', 'Markets error');
    }
  });

  // Sector Analytics
  app.get('/api/sectors', async (req, res) => {
    try {
      const provider = parseProvider(req.query.provider);
      const sectors = await marketEngine.getSectors(provider);
      res.json({ sectors, lastUpdated: new Date().toISOString() });
    } catch (error) {
      return sendFeedError(res, error, 'Failed to fetch sectors', 'Sectors error');
    }
  });

  // Individual Coin Detail
  app.get('/api/coins/:id', async (req, res) => {
    try {
      const provider = parseProvider(req.query.provider);
      const timeframe = parseTimeframe(req.query.timeframe);
      const coinId = Number(req.params.id);
      if (!Number.isFinite(coinId)) {
        return res.status(400).json({ error: 'Invalid coin ID' });
      }
      const detail = await marketEngine.getCoinDetail(coinId, provider, timeframe);
      if (!detail) {
        return res.status(404).json({ error: 'Coin not found' });
      }
      res.json(detail);
    } catch (error) {
      return sendFeedError(res, error, 'Failed to fetch coin details', 'Coin detail error');
    }
  });

  // Individual Coin Chart
  app.get('/api/coins/:id/chart', async (req, res) => {
    try {
      const provider = parseProvider(req.query.provider);
      const range = String(req.query.range || '24h');
      const coinId = Number(req.params.id);
      if (!Number.isFinite(coinId)) {
        return res.status(400).json({ error: 'Invalid coin ID' });
      }
      const points = await marketEngine.getCoinChart(coinId, range, provider);
      res.json({ points, range });
    } catch (error) {
      return sendFeedError(res, error, 'Failed to load chart data', 'Coin chart error');
    }
  });

  // Engine Status & Snapshot Trigger
  app.get('/api/diagnostics', (req, res) => {
    const provider = parseProvider(req.query.provider);
    const status = marketEngine.getStatus(provider);
    res.json({
      ...status,
      serverTimeUtc: new Date().toISOString(),
    });
  });

  app.post('/api/snapshots/collect', async (req, res) => {
    try {
      const provider = parseProvider(req.body?.provider);
      const result = await marketEngine.collectSnapshotsNow(provider);
      res.json({ ok: true, ...result, timestamp: new Date().toISOString() });
    } catch (error) {
      return sendFeedError(res, error, 'Snapshot collection failed', 'Snapshot collection error');
    }
  });

  // Evaluate client-provided alert rules against current market
  app.post('/api/alerts/evaluate', async (req, res) => {
    try {
      const body = req.body as {
        provider?: DataProvider;
        rules?: AlertRule[];
        triggered?: TriggeredAlert[];
      };
      const provider = parseProvider(body.provider);
      const rules = Array.isArray(body.rules) ? body.rules : [];
      if (rules.length === 0) {
        return res.json({ updatedRules: [], newTriggers: [] });
      }
      const { coins } = await marketEngine.getEnrichedCoins(provider, '24h');
      const evalResult = marketEngine.evaluateAlertRules(rules, coins, body.triggered || []);
      res.json(evalResult);
    } catch (error) {
      return sendFeedError(res, error, 'Alert evaluation failed', 'Alert evaluation error');
    }
  });

  // Optional User Account Auth & Persisted State (Watchlists, Alerts, Presets)
  app.post('/api/auth/register', (req, res) => {
    try {
      const { email, name, password } = req.body as { email?: string; name?: string; password?: string };
      if (!email || !password || password.length < 6) {
        return res.status(400).json({ error: 'Valid email and password (min 6 characters) required.' });
      }
      const user = storage.registerUser(email, name || '', password);
      const token = signToken(user.userId);
      const state = storage.getUserState(user.userId);
      res.json({ user, token, state });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Registration failed' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const { email, password } = req.body as { email?: string; password?: string };
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }
      const user = storage.authenticateUser(email, password);
      const token = signToken(user.userId);
      const state = storage.getUserState(user.userId);
      res.json({ user, token, state });
    } catch (error) {
      res.status(401).json({ error: error instanceof Error ? error.message : 'Invalid credentials' });
    }
  });

  app.get('/api/auth/me', optionalAuth, (req: AuthedRequest, res) => {
    if (!req.userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    const user = storage.getUserById(req.userId);
    if (!user) {
      return res.status(401).json({ error: 'Session expired' });
    }
    const state = storage.getUserState(user.userId);
    res.json({ user, state });
  });

  app.put('/api/user/state', optionalAuth, (req: AuthedRequest, res) => {
    if (!req.userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const updated = storage.saveUserState(req.userId, req.body || {});
    res.json({ state: updated });
  });

  // Guarantee unmatched /api/* routes return JSON instead of falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  return app;
}
