import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  AlertRule,
  ConnectionStatus,
  CurrencyCode,
  DataProvider,
  EarlyMomentumFilters,
  EarlyMomentumPreset,
  FilterPreset,
  MarketCapThresholds,
  ScannerFilters,
  TriggeredAlert,
  UserSession,
  Watchlist,
} from '../types/market.ts';
import { safeReadJson } from '../utils/api.ts';

export type PageRoute =
  | 'dashboard'
  | 'early-momentum'
  | 'markets'
  | 'gainers'
  | 'losers'
  | 'sectors'
  | 'watchlist'
  | 'alerts'
  | 'about'
  | 'coin';

interface StatusState {
  status: ConnectionStatus;
  feedConfigured: boolean;
  lastCollectionAt: string | null;
  lastSnapshotAdded: number;
  snapshotStats: {
    totalSnapshots: number;
    retentionHours: number;
    earliestSnapshotAt: string | null;
    latestSnapshotAt: string | null;
    bySource: Record<string, number>;
  };
}

export const DEFAULT_SCANNER_FILTERS: ScannerFilters = {
  rankMode: 'top1000',
  rankMin: 1,
  rankMax: 1000,
  timeframe: '24h',
  sectors: [],
  marketCapTier: 'all',
  marketCapMin: null,
  marketCapMax: null,
  volumePreset: 'all',
  volumeMin: null,
  volumeMax: null,
  changePreset: 'all',
  changeMin: null,
  changeMax: null,
  minVolMcapRatio: null,
  minMarketPairs: null,
  excludeStablecoins: true,
  excludeWrapped: true,
  excludeInactive: true,
  excludeLowLiquidity: false,
  search: '',
  accelWindow: '15m',
  minAccelerationPp: null,
  accelCategory: 'all',
  volumeWindow: '1h',
  minVolumeRatio: null,
  volumePatternFilter: 'all',
  minEarlyScore: null,
  sortBy: 'change_desc',
};

const DEFAULT_CAP_THRESHOLDS: MarketCapThresholds = {
  microMax: 50_000_000,
  smallMax: 500_000_000,
  midMax: 10_000_000_000,
};

const DEFAULT_WATCHLISTS: Watchlist[] = [
  {
    id: 'core-momentum',
    name: 'Core Momentum Watchlist',
    coinIds: [1, 1027, 5426, 5805, 1975, 20947],
    createdAt: new Date().toISOString(),
  },
];

const LS_KEYS = {
  theme: 'coinpulse_theme',
  currency: 'coinpulse_currency',
  watchlists: 'coinpulse_watchlists',
  alerts: 'coinpulse_alerts',
  triggered: 'coinpulse_triggered_alerts',
  presets: 'coinpulse_filter_presets',
  earlyPresets: 'coinpulse_early_presets',
  thresholds: 'coinpulse_cap_thresholds',
  token: 'coinpulse_auth_token',
};

interface AppContextValue {
  page: PageRoute;
  selectedCoinId: number | null;
  selectedSectorFilter: string | null;
  navigate: (page: PageRoute, opts?: { coinId?: number; sector?: string | null }) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  provider: DataProvider;
  setProvider: (p: DataProvider) => void;
  btcPriceUsd: number;
  ethPriceUsd: number;
  setReferencePrices: (btc: number, eth: number) => void;
  systemStatus: StatusState | null;
  refreshStatus: () => Promise<void>;
  watchlists: Watchlist[];
  activeWatchlistId: string;
  setActiveWatchlistId: (id: string) => void;
  isCoinWatchlisted: (coinId: number) => boolean;
  toggleCoinWatchlist: (coinId: number, watchlistId?: string) => void;
  createWatchlist: (name: string) => void;
  deleteWatchlist: (id: string) => void;
  alerts: AlertRule[];
  triggeredAlerts: TriggeredAlert[];
  addAlertRule: (rule: Omit<AlertRule, 'id' | 'createdAt' | 'lastTriggeredAt' | 'lastTriggeredValue'>) => void;
  toggleAlertRule: (id: string) => void;
  deleteAlertRule: (id: string) => void;
  markAlertsRead: () => void;
  clearTriggeredAlerts: () => void;
  presets: FilterPreset[];
  savePreset: (name: string, mode: FilterPreset['mode'], filters: ScannerFilters) => void;
  deletePreset: (id: string) => void;
  earlyPresets: EarlyMomentumPreset[];
  saveEarlyPreset: (name: string, tab: 'bullish' | 'bearish', filters: EarlyMomentumFilters) => void;
  deleteEarlyPreset: (id: string) => void;
  capThresholds: MarketCapThresholds;
  setCapThresholds: (t: MarketCapThresholds) => void;
  user: UserSession | null;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, name: string, password: string) => Promise<void>;
  logout: () => void;
  alertModalCoin: { id: number; symbol: string; name: string; price: number } | null;
  setAlertModalCoin: (coin: { id: number; symbol: string; name: string; price: number } | null) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [page, setPage] = useState<PageRoute>('dashboard');
  const [selectedCoinId, setSelectedCoinId] = useState<number | null>(null);
  const [selectedSectorFilter, setSelectedSectorFilter] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(LS_KEYS.theme);
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    const saved = localStorage.getItem(LS_KEYS.currency) as CurrencyCode | null;
    return saved && ['USD', 'EUR', 'GBP', 'BTC', 'ETH'].includes(saved) ? saved : 'USD';
  });

  const [provider, setProvider] = useState<DataProvider>('coinmarketcap');
  const [btcPriceUsd, setBtcPriceUsd] = useState<number>(98420.5);
  const [ethPriceUsd, setEthPriceUsd] = useState<number>(3685.4);
  const [systemStatus, setSystemStatus] = useState<StatusState | null>(null);

  const [watchlists, setWatchlists] = useState<Watchlist[]>(() =>
    readLocalJson(LS_KEYS.watchlists, DEFAULT_WATCHLISTS)
  );
  const [activeWatchlistId, setActiveWatchlistId] = useState<string>(() => {
    const lists = readLocalJson<Watchlist[]>(LS_KEYS.watchlists, DEFAULT_WATCHLISTS);
    return lists[0]?.id || 'core-momentum';
  });

  const [alerts, setAlerts] = useState<AlertRule[]>(() => readLocalJson(LS_KEYS.alerts, []));
  const [triggeredAlerts, setTriggeredAlerts] = useState<TriggeredAlert[]>(() =>
    readLocalJson(LS_KEYS.triggered, [])
  );
  const [presets, setPresets] = useState<FilterPreset[]>(() => readLocalJson(LS_KEYS.presets, []));
  const [earlyPresets, setEarlyPresets] = useState<EarlyMomentumPreset[]>(() =>
    readLocalJson(LS_KEYS.earlyPresets, [])
  );
  const [capThresholds, setCapThresholdsState] = useState<MarketCapThresholds>(() =>
    readLocalJson(LS_KEYS.thresholds, DEFAULT_CAP_THRESHOLDS)
  );

  const [user, setUser] = useState<UserSession | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(() => localStorage.getItem(LS_KEYS.token));
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [alertModalCoin, setAlertModalCoin] = useState<{
    id: number;
    symbol: string;
    name: string;
    price: number;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Apply dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(LS_KEYS.theme, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setCurrency = useCallback((c: CurrencyCode) => {
    setCurrencyState(c);
    localStorage.setItem(LS_KEYS.currency, c);
  }, []);

  const setReferencePrices = useCallback((btc: number, eth: number) => {
    if (btc > 0) setBtcPriceUsd(btc);
    if (eth > 0) setEthPriceUsd(eth);
  }, []);

  const navigate = useCallback(
    (nextPage: PageRoute, opts?: { coinId?: number; sector?: string | null }) => {
      setPage(nextPage);
      if (opts?.coinId !== undefined) setSelectedCoinId(opts.coinId);
      if (opts && 'sector' in opts) setSelectedSectorFilter(opts.sector ?? null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const refreshStatus = useCallback(async () => {
    const fallbackStatus: StatusState = {
      status: 'disconnected',
      feedConfigured: false,
      lastCollectionAt: null,
      lastSnapshotAdded: 0,
      snapshotStats: {
        totalSnapshots: 0,
        retentionHours: 24,
        earliestSnapshotAt: null,
        latestSnapshotAt: null,
        bySource: {},
      },
    };
    try {
      const res = await fetch(`/api/status?provider=${provider}`);
      if (res.ok) {
        const data = await safeReadJson<StatusState>(res);
        setSystemStatus(data);
      } else {
        setSystemStatus((prev) => prev ?? fallbackStatus);
      }
    } catch {
      setSystemStatus((prev) => prev ?? fallbackStatus);
    }
  }, [provider]);

  useEffect(() => {
    void refreshStatus();
    const timer = setInterval(() => void refreshStatus(), 30_000);
    return () => clearInterval(timer);
  }, [refreshStatus]);

  // Restore signed-in session if token exists
  useEffect(() => {
    if (!authToken) return;
    fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? safeReadJson<{ user?: UserSession; state?: Record<string, unknown> }>(res) : null))
      .then((data) => {
        if (data?.user) {
          setUser(data.user);
          if (data.state) {
            const st = data.state;
            if (Array.isArray(st.watchlists)) setWatchlists(st.watchlists as Watchlist[]);
            if (Array.isArray(st.alerts)) setAlerts(st.alerts as AlertRule[]);
            if (Array.isArray(st.triggeredAlerts)) setTriggeredAlerts(st.triggeredAlerts as TriggeredAlert[]);
            if (Array.isArray(st.presets)) setPresets(st.presets as FilterPreset[]);
            if (Array.isArray(st.earlyPresets)) setEarlyPresets(st.earlyPresets as EarlyMomentumPreset[]);
            if (st.capThresholds) setCapThresholdsState(st.capThresholds as MarketCapThresholds);
          }
        } else {
          localStorage.removeItem(LS_KEYS.token);
          setAuthToken(null);
        }
      })
      .catch(() => {});
  }, [authToken]);

  const syncUserState = useCallback(
    (
      partial: Partial<{
        watchlists: Watchlist[];
        alerts: AlertRule[];
        triggeredAlerts: TriggeredAlert[];
        presets: FilterPreset[];
        earlyPresets: EarlyMomentumPreset[];
        capThresholds: MarketCapThresholds;
      }>
    ) => {
      if (partial.watchlists) localStorage.setItem(LS_KEYS.watchlists, JSON.stringify(partial.watchlists));
      if (partial.alerts) localStorage.setItem(LS_KEYS.alerts, JSON.stringify(partial.alerts));
      if (partial.triggeredAlerts) localStorage.setItem(LS_KEYS.triggered, JSON.stringify(partial.triggeredAlerts));
      if (partial.presets) localStorage.setItem(LS_KEYS.presets, JSON.stringify(partial.presets));
      if (partial.earlyPresets) localStorage.setItem(LS_KEYS.earlyPresets, JSON.stringify(partial.earlyPresets));
      if (partial.capThresholds) localStorage.setItem(LS_KEYS.thresholds, JSON.stringify(partial.capThresholds));

      if (authToken) {
        fetch('/api/user/state', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(partial),
        }).catch(() => {});
      }
    },
    [authToken]
  );

  // Periodic alert evaluation against live market
  useEffect(() => {
    if (alerts.length === 0 || !systemStatus?.feedConfigured) return;
    const runEval = async () => {
      try {
        const res = await fetch('/api/alerts/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider, rules: alerts, triggered: triggeredAlerts }),
        });
        if (!res.ok) return;
        const data = await safeReadJson<{
          updatedRules: AlertRule[];
          newTriggers: TriggeredAlert[];
        }>(res);
        if (data.newTriggers && data.newTriggers.length > 0) {
          const nextTriggered = [...data.newTriggers, ...triggeredAlerts].slice(0, 150);
          setAlerts(data.updatedRules);
          setTriggeredAlerts(nextTriggered);
          syncUserState({ alerts: data.updatedRules, triggeredAlerts: nextTriggered });
          showToast(`Alert triggered: ${data.newTriggers[0].message}`);

          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            for (const trig of data.newTriggers.slice(0, 2)) {
              new Notification(`CoinPulse Alert: ${trig.coinSymbol}`, { body: trig.message });
            }
          }
        }
      } catch {
        // Silent background check
      }
    };
    const t = setInterval(runEval, 25_000);
    return () => clearInterval(t);
  }, [alerts, triggeredAlerts, provider, systemStatus?.feedConfigured, syncUserState, showToast]);

  const isCoinWatchlisted = useCallback(
    (coinId: number) => watchlists.some((w) => w.coinIds.includes(coinId)),
    [watchlists]
  );

  const toggleCoinWatchlist = useCallback(
    (coinId: number, watchlistId?: string) => {
      const targetId = watchlistId || activeWatchlistId || watchlists[0]?.id;
      const next = watchlists.map((w) => {
        if (w.id !== targetId) return w;
        const exists = w.coinIds.includes(coinId);
        return {
          ...w,
          coinIds: exists ? w.coinIds.filter((id) => id !== coinId) : [...w.coinIds, coinId],
        };
      });
      setWatchlists(next);
      syncUserState({ watchlists: next });
      const added = next.find((w) => w.id === targetId)?.coinIds.includes(coinId);
      showToast(added ? 'Added to watchlist' : 'Removed from watchlist');
    },
    [watchlists, activeWatchlistId, syncUserState, showToast]
  );

  const createWatchlist = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const created: Watchlist = {
        id: `wl-${Date.now()}`,
        name: trimmed,
        coinIds: [],
        createdAt: new Date().toISOString(),
      };
      const next = [...watchlists, created];
      setWatchlists(next);
      setActiveWatchlistId(created.id);
      syncUserState({ watchlists: next });
      showToast(`Created watchlist "${trimmed}"`);
    },
    [watchlists, syncUserState, showToast]
  );

  const deleteWatchlist = useCallback(
    (id: string) => {
      if (watchlists.length <= 1) {
        showToast('At least one watchlist must remain');
        return;
      }
      const next = watchlists.filter((w) => w.id !== id);
      setWatchlists(next);
      if (activeWatchlistId === id && next[0]) setActiveWatchlistId(next[0].id);
      syncUserState({ watchlists: next });
    },
    [watchlists, activeWatchlistId, syncUserState, showToast]
  );

  const addAlertRule = useCallback(
    (rule: Omit<AlertRule, 'id' | 'createdAt' | 'lastTriggeredAt' | 'lastTriggeredValue'>) => {
      const newRule: AlertRule = {
        ...rule,
        id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
        lastTriggeredAt: null,
        lastTriggeredValue: null,
      };
      const next = [newRule, ...alerts];
      setAlerts(next);
      syncUserState({ alerts: next });
      showToast(`Alert created for ${rule.coinSymbol}`);
    },
    [alerts, syncUserState, showToast]
  );

  const toggleAlertRule = useCallback(
    (id: string) => {
      const next = alerts.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a));
      setAlerts(next);
      syncUserState({ alerts: next });
    },
    [alerts, syncUserState]
  );

  const deleteAlertRule = useCallback(
    (id: string) => {
      const next = alerts.filter((a) => a.id !== id);
      setAlerts(next);
      syncUserState({ alerts: next });
    },
    [alerts, syncUserState]
  );

  const markAlertsRead = useCallback(() => {
    const next = triggeredAlerts.map((t) => ({ ...t, read: true }));
    setTriggeredAlerts(next);
    syncUserState({ triggeredAlerts: next });
  }, [triggeredAlerts, syncUserState]);

  const clearTriggeredAlerts = useCallback(() => {
    setTriggeredAlerts([]);
    syncUserState({ triggeredAlerts: [] });
  }, [syncUserState]);

  const savePreset = useCallback(
    (name: string, mode: FilterPreset['mode'], filters: ScannerFilters) => {
      const preset: FilterPreset = {
        id: `preset-${Date.now()}`,
        name: name.trim() || `Preset ${presets.length + 1}`,
        mode,
        filters,
        createdAt: new Date().toISOString(),
      };
      const next = [preset, ...presets];
      setPresets(next);
      syncUserState({ presets: next });
      showToast(`Saved preset "${preset.name}"`);
    },
    [presets, syncUserState, showToast]
  );

  const deletePreset = useCallback(
    (id: string) => {
      const next = presets.filter((p) => p.id !== id);
      setPresets(next);
      syncUserState({ presets: next });
    },
    [presets, syncUserState]
  );

  const saveEarlyPreset = useCallback(
    (name: string, tab: 'bullish' | 'bearish', filters: EarlyMomentumFilters) => {
      const preset: EarlyMomentumPreset = {
        id: `early-preset-${Date.now()}`,
        name: name.trim() || `Early Preset ${earlyPresets.length + 1}`,
        tab,
        filters,
        createdAt: new Date().toISOString(),
      };
      const next = [preset, ...earlyPresets];
      setEarlyPresets(next);
      syncUserState({ earlyPresets: next });
      showToast(`Saved Early Momentum preset "${preset.name}"`);
    },
    [earlyPresets, syncUserState, showToast]
  );

  const deleteEarlyPreset = useCallback(
    (id: string) => {
      const next = earlyPresets.filter((p) => p.id !== id);
      setEarlyPresets(next);
      syncUserState({ earlyPresets: next });
    },
    [earlyPresets, syncUserState]
  );

  const setCapThresholds = useCallback(
    (t: MarketCapThresholds) => {
      setCapThresholdsState(t);
      syncUserState({ capThresholds: t });
    },
    [syncUserState]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await safeReadJson<{
        error?: string;
        token: string;
        user: UserSession;
        state?: {
          watchlists?: Watchlist[];
          alerts?: AlertRule[];
          presets?: FilterPreset[];
          earlyPresets?: EarlyMomentumPreset[];
        };
      }>(res);
      if (!res.ok) throw new Error(data.error || 'Sign in failed');
      localStorage.setItem(LS_KEYS.token, data.token);
      setAuthToken(data.token);
      setUser(data.user);
      if (data.state?.watchlists) setWatchlists(data.state.watchlists);
      if (data.state?.alerts) setAlerts(data.state.alerts);
      if (data.state?.presets) setPresets(data.state.presets);
      if (data.state?.earlyPresets) setEarlyPresets(data.state.earlyPresets);
      setAuthModalOpen(false);
      showToast(`Signed in as ${data.user.name}`);
    },
    [showToast]
  );

  const register = useCallback(
    async (email: string, name: string, password: string) => {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, name, password }),
      });
      const data = await safeReadJson<{ error?: string; token: string; user: UserSession }>(res);
      if (!res.ok) throw new Error(data.error || 'Registration failed');
      localStorage.setItem(LS_KEYS.token, data.token);
      setAuthToken(data.token);
      setUser(data.user);
      setAuthModalOpen(false);
      showToast(`Account created for ${data.user.name}`);
    },
    [showToast]
  );

  const logout = useCallback(() => {
    localStorage.removeItem(LS_KEYS.token);
    setAuthToken(null);
    setUser(null);
    showToast('Signed out');
  }, [showToast]);

  return (
    <AppContext.Provider
      value={{
        page,
        selectedCoinId,
        selectedSectorFilter,
        navigate,
        theme,
        toggleTheme,
        currency,
        setCurrency,
        provider,
        setProvider,
        btcPriceUsd,
        ethPriceUsd,
        setReferencePrices,
        systemStatus,
        refreshStatus,
        watchlists,
        activeWatchlistId,
        setActiveWatchlistId,
        isCoinWatchlisted,
        toggleCoinWatchlist,
        createWatchlist,
        deleteWatchlist,
        alerts,
        triggeredAlerts,
        addAlertRule,
        toggleAlertRule,
        deleteAlertRule,
        markAlertsRead,
        clearTriggeredAlerts,
        presets,
        savePreset,
        deletePreset,
        earlyPresets,
        saveEarlyPreset,
        deleteEarlyPreset,
        capThresholds,
        setCapThresholds,
        user,
        authModalOpen,
        setAuthModalOpen,
        login,
        register,
        logout,
        alertModalCoin,
        setAlertModalCoin,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
