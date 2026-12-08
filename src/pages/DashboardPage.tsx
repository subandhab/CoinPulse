import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Bell,
  Compass,
  RefreshCw,
  Star,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { CoinLogo } from '../components/CoinLogo.tsx';
import { EarlyMomentumWidget } from '../components/EarlyMomentumWidget.tsx';
import { MomentumAccelerationWidget } from '../components/MomentumAccelerationWidget.tsx';
import { UnusualVolumeWidget } from '../components/UnusualVolumeWidget.tsx';
import { useApp } from '../context/AppContext.tsx';
import type {
  CoinMarketItem,
  GlobalMetrics,
  MarketOverviewPoint,
  SectorSummary,
} from '../types/market.ts';
import {
  formatCompactCurrency,
  formatPercent,
  formatPrice,
  formatRelativeTime,
} from '../utils/format.ts';
import { fetchJson } from '../utils/api.ts';

interface DashboardData {
  globalMetrics: GlobalMetrics;
  topGainers: CoinMarketItem[];
  topLosers: CoinMarketItem[];
  trendingCoins: CoinMarketItem[];
  acceleratingCoins: CoinMarketItem[];
  unusualVolumeCoins: CoinMarketItem[];
  earlyMomentumCoins: CoinMarketItem[];
  sectors: SectorSummary[];
  overviewSeries: Record<'1h' | '24h' | '7d' | '30d', MarketOverviewPoint[]>;
  dataMode: 'live' | 'cached' | 'stale';
  dataSource: string;
  lastCollectionAt: string | null;
  lastUpdated: string;
}

export const DashboardPage: React.FC = () => {
  const {
    provider,
    currency,
    btcPriceUsd,
    ethPriceUsd,
    setReferencePrices,
    navigate,
    isCoinWatchlisted,
    toggleCoinWatchlist,
    triggeredAlerts,
    markAlertsRead,
    systemStatus,
    refreshStatus,
  } = useApp();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartRange, setChartRange] = useState<'1h' | '24h' | '7d' | '30d'>('24h');

  const fetchDashboard = useCallback(async () => {
    if (!systemStatus) return;
    if (!systemStatus.feedConfigured) {
      setLoading(false);
      setError('Live market feed requires CMC_API_KEY to be configured in your server environment secrets.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const json = await fetchJson<DashboardData>(`/api/dashboard?provider=${provider}`);
      setData(json);

      const btc = json.trendingCoins?.find((c) => c.symbol === 'BTC');
      const eth = json.trendingCoins?.find((c) => c.symbol === 'ETH');
      if (btc || eth) {
        setReferencePrices(btc?.price || btcPriceUsd, eth?.price || ethPriceUsd);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, [provider, systemStatus, setReferencePrices, btcPriceUsd, ethPriceUsd]);

  useEffect(() => {
    void fetchDashboard();
    const timer = setInterval(() => void fetchDashboard(), 60_000);
    return () => clearInterval(timer);
  }, [fetchDashboard, systemStatus?.lastCollectionAt]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl border border-[#E5EAF2] bg-white dark:border-slate-800 dark:bg-[#111A2E]"
            />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl border border-[#E5EAF2] bg-white dark:border-slate-800 dark:bg-[#111A2E]" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-xl border border-[#E5EAF2] bg-white p-8 text-center dark:border-slate-800 dark:bg-[#111A2E]">
        <h2 className="text-base font-semibold text-[#14213D] dark:text-white">
          Real-Time Market Feed Not Active
        </h2>
        <p className="mt-1.5 text-sm text-[#687386] dark:text-slate-400 max-w-xl mx-auto">
          {error}
        </p>
        <button
          onClick={() => {
            void refreshStatus().then(() => fetchDashboard());
          }}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#3861FB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2950E8]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry Connection
        </button>
      </div>
    );
  }

  if (!data) return null;

  const gm = data.globalMetrics;
  const totalBreadth = Math.max(1, gm.gainingCount + gm.losingCount + gm.flatCount);
  const gainPct = Math.round((gm.gainingCount / totalBreadth) * 100);
  const losePct = Math.round((gm.losingCount / totalBreadth) * 100);
  const flatPct = Math.max(0, 100 - gainPct - losePct);
  const chartPoints = data.overviewSeries[chartRange] || [];

  const sentimentColor = gm.sentimentLabel.includes('Bullish')
    ? 'text-[#16A36A]'
    : gm.sentimentLabel.includes('Bearish')
    ? 'text-[#E34D59]'
    : 'text-[#687386] dark:text-slate-300';

  const recentTriggered = triggeredAlerts.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#14213D] dark:text-white">
            Market Intelligence Overview
          </h1>
          <p className="mt-0.5 text-sm text-[#687386] dark:text-slate-400">
            Find the Momentum. Discover Your Next Trade · {data.dataSource} ·{' '}
            <span
              className={
                data.dataMode === 'live'
                  ? 'font-semibold text-[#16A36A]'
                  : data.dataMode === 'stale'
                  ? 'font-semibold text-amber-600 dark:text-amber-400'
                  : 'font-semibold text-[#3861FB] dark:text-blue-400'
              }
            >
              {data.dataMode === 'live'
                ? 'Live'
                : data.dataMode === 'cached'
                ? 'Cached'
                : 'Stale'}
            </span>{' '}
            · Updated {formatRelativeTime(gm.lastUpdated)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => navigate('early-momentum')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3861FB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2950E8] whitespace-nowrap"
          >
            <Compass className="h-3.5 w-3.5" />
            Early Momentum
          </button>
          <button
            onClick={() => navigate('gainers')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-white whitespace-nowrap"
          >
            <TrendingUp className="h-3.5 w-3.5 text-[#16A36A]" />
            Scan Gainers
          </button>
          <button
            onClick={() => navigate('losers')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-white whitespace-nowrap"
          >
            <TrendingDown className="h-3.5 w-3.5 text-[#E34D59]" />
            Scan Losers
          </button>
          <button
            onClick={() => void fetchDashboard()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5EAF2] bg-white text-[#687386] hover:text-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            title="Refresh Dashboard"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Triggered Alerts Strip */}
      {recentTriggered.length > 0 && (
        <div className="rounded-xl border border-[#3861FB]/30 bg-[#EAF1FF]/60 p-4 dark:border-blue-500/30 dark:bg-blue-950/30">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#14213D] dark:text-white">
              <Bell className="h-4 w-4 text-[#3861FB]" />
              <span>Triggered Alerts ({triggeredAlerts.length})</span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button
                onClick={markAlertsRead}
                className="text-[#687386] hover:text-[#14213D] dark:text-slate-400"
              >
                Mark read
              </button>
              <button
                onClick={() => navigate('alerts')}
                className="font-semibold text-[#3861FB] hover:underline"
              >
                Open Alert Center
              </button>
            </div>
          </div>
          <div className="mt-2 grid gap-2 md:grid-cols-3">
            {recentTriggered.map((t) => (
              <button
                key={t.id}
                onClick={() => navigate('coin', { coinId: t.coinId })}
                className="rounded-lg border border-[#E5EAF2] bg-white px-3 py-2 text-left text-xs hover:border-[#3861FB] dark:border-slate-800 dark:bg-[#111A2E]"
              >
                <div className="font-semibold text-[#14213D] dark:text-white">{t.message}</div>
                <div className="mt-0.5 text-[11px] text-[#687386] dark:text-slate-400">
                  {formatRelativeTime(t.triggeredAt)} · {t.timeframe}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* A. Global Market Statistics (8 Compact Cards) */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#E5EAF2] bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="text-xs font-medium text-[#687386] dark:text-slate-400">
            Total Market Cap
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono-num text-lg font-bold text-[#14213D] dark:text-white">
              {formatCompactCurrency(gm.totalMarketCap, currency, btcPriceUsd, ethPriceUsd)}
            </span>
            <span
              className={`font-mono-num text-xs font-semibold ${
                gm.marketCapChange24h >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
              }`}
            >
              {formatPercent(gm.marketCapChange24h)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5EAF2] bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="text-xs font-medium text-[#687386] dark:text-slate-400">
            24h Trading Volume
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono-num text-lg font-bold text-[#14213D] dark:text-white">
              {formatCompactCurrency(gm.totalVolume24h, currency, btcPriceUsd, ethPriceUsd)}
            </span>
            <span
              className={`font-mono-num text-xs font-semibold ${
                gm.volumeChange24h >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
              }`}
            >
              {formatPercent(gm.volumeChange24h)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5EAF2] bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="text-xs font-medium text-[#687386] dark:text-slate-400">
            Listed Cryptocurrencies
          </div>
          <div className="mt-1.5 font-mono-num text-lg font-bold text-[#14213D] dark:text-white">
            {gm.totalCryptocurrencies.toLocaleString()}
          </div>
        </div>

        <div className="rounded-xl border border-[#E5EAF2] bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="text-xs font-medium text-[#687386] dark:text-slate-400">
            BTC / ETH Dominance
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono-num text-lg font-bold text-[#14213D] dark:text-white">
            <span>{gm.btcDominance.toFixed(1)}%</span>
            <span className="text-xs font-normal text-[#687386]">/</span>
            <span className="text-base font-semibold text-[#3861FB]">
              {gm.ethDominance.toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5EAF2] bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="text-xs font-medium text-[#687386] dark:text-slate-400">
            Overall Market Sentiment
          </div>
          <div className={`mt-1.5 text-lg font-bold ${sentimentColor}`}>
            {gm.sentimentLabel}
          </div>
        </div>

        <div className="rounded-xl border border-[#E5EAF2] bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="text-xs font-medium text-[#687386] dark:text-slate-400">
            Gaining Coins (24h)
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="font-mono-num text-lg font-bold text-[#16A36A]">
              {gm.gainingCount}
            </span>
            <span className="font-mono-num text-xs text-[#687386] dark:text-slate-400">
              {gainPct}% of tracked
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5EAF2] bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="text-xs font-medium text-[#687386] dark:text-slate-400">
            Losing Coins (24h)
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="font-mono-num text-lg font-bold text-[#E34D59]">
              {gm.losingCount}
            </span>
            <span className="font-mono-num text-xs text-[#687386] dark:text-slate-400">
              {losePct}% of tracked
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5EAF2] bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="text-xs font-medium text-[#687386] dark:text-slate-400">
            Top Performing Sector
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <button
              onClick={() => navigate('sectors')}
              className="truncate text-sm font-bold text-[#14213D] hover:text-[#3861FB] dark:text-white"
            >
              {gm.strongestSector?.name || '—'}
            </button>
            {gm.strongestSector && (
              <span className="font-mono-num text-xs font-semibold text-[#16A36A] shrink-0">
                {formatPercent(gm.strongestSector.avgChange24h)}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* B. Market Overview Chart + D. Market Momentum Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-[#E5EAF2] bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#14213D] dark:text-white">
                Global Market Cap Performance
              </h2>
              <p className="text-xs text-[#687386] dark:text-slate-400">
                Aggregate market capitalization trajectory across active assets
              </p>
            </div>
            <div className="inline-flex items-center gap-1 rounded-lg bg-[#F5F8FC] p-1 dark:bg-slate-900">
              {(['1h', '24h', '7d', '30d'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setChartRange(r)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    chartRange === r
                      ? 'bg-white text-[#3861FB] shadow-xs dark:bg-slate-800 dark:text-blue-400'
                      : 'text-[#687386] hover:text-[#14213D] dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {r.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartPoints} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="coinpulseCapFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3861FB" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#3861FB" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF2" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#687386' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  tickFormatter={(v) =>
                    formatCompactCurrency(Number(v), currency, btcPriceUsd, ethPriceUsd)
                  }
                  tick={{ fontSize: 11, fill: '#687386' }}
                  axisLine={false}
                  tickLine={false}
                  width={78}
                />
                <Tooltip
                  formatter={(value) => [
                    formatCompactCurrency(Number(value ?? 0), currency, btcPriceUsd, ethPriceUsd),
                    'Market Cap',
                  ]}
                  contentStyle={{
                    borderRadius: 8,
                    borderColor: '#E5EAF2',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="totalMarketCap"
                  stroke="#3861FB"
                  strokeWidth={2}
                  fill="url(#coinpulseCapFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Market Momentum Overview */}
        <div className="rounded-xl border border-[#E5EAF2] bg-white p-5 flex flex-col justify-between dark:border-slate-800 dark:bg-[#111A2E]">
          <div>
            <h2 className="text-base font-bold text-[#14213D] dark:text-white">
              Market Momentum Breadth
            </h2>
            <p className="mt-0.5 text-xs text-[#687386] dark:text-slate-400">
              24-hour directional distribution across {totalBreadth} tracked coins
            </p>

            {/* Stacked Breadth Bar */}
            <div className="mt-5">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#F5F8FC] dark:bg-slate-800">
                <div style={{ width: `${gainPct}%` }} className="bg-[#16A36A]" title={`Gaining: ${gm.gainingCount}`} />
                <div style={{ width: `${flatPct}%` }} className="bg-[#94A3B8]" title={`Minimal move: ${gm.flatCount}`} />
                <div style={{ width: `${losePct}%` }} className="bg-[#E34D59]" title={`Losing: ${gm.losingCount}`} />
              </div>

              <div className="mt-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#687386] dark:text-slate-400">Gaining (&gt; +0.5%)</span>
                  <span className="font-mono-num font-semibold text-[#16A36A]">
                    {gm.gainingCount} ({gainPct}%)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#687386] dark:text-slate-400">Minimal Movement (±0.5%)</span>
                  <span className="font-mono-num font-semibold text-[#14213D] dark:text-slate-200">
                    {gm.flatCount} ({flatPct}%)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#687386] dark:text-slate-400">Losing (&lt; -0.5%)</span>
                  <span className="font-mono-num font-semibold text-[#E34D59]">
                    {gm.losingCount} ({losePct}%)
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-2.5 border-t border-[#E5EAF2] pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#687386] dark:text-slate-400">Strongest Sector</span>
              {gm.strongestSector ? (
                <button
                  onClick={() => navigate('sectors')}
                  className="font-semibold text-[#16A36A] hover:underline"
                >
                  {gm.strongestSector.name} ({formatPercent(gm.strongestSector.avgChange24h)})
                </button>
              ) : (
                <span>—</span>
              )}
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#687386] dark:text-slate-400">Weakest Sector</span>
              {gm.weakestSector ? (
                <button
                  onClick={() => navigate('sectors')}
                  className="font-semibold text-[#E34D59] hover:underline"
                >
                  {gm.weakestSector.name} ({formatPercent(gm.weakestSector.avgChange24h)})
                </button>
              ) : (
                <span>—</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* C. Top Market Movers (Side-by-Side Gainers & Losers) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top Gainers */}
        <div className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="flex items-center justify-between border-b border-[#E5EAF2] px-5 py-3.5 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-[#14213D] dark:text-white">
                Top Gainers (24h)
              </h2>
              <p className="text-xs text-[#687386] dark:text-slate-400">
                Strongest positive momentum setups
              </p>
            </div>
            <button
              onClick={() => navigate('gainers')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#3861FB] hover:underline whitespace-nowrap"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F8FC] text-[#687386] dark:bg-slate-900/70 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Coin</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Price</th>
                  <th className="px-3 py-2.5 text-right font-semibold">24h %</th>
                  <th className="px-3 py-2.5 text-right font-semibold hidden sm:table-cell">Market Cap</th>
                  <th className="px-4 py-2.5 text-right font-semibold hidden md:table-cell">24h Vol</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
                {data.topGainers.map((coin) => (
                  <tr
                    key={coin.id}
                    onClick={() => navigate('coin', { coinId: coin.id })}
                    className="cursor-pointer hover:bg-[#F5F8FC]/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <CoinLogo logo={coin.logo} symbol={coin.symbol} name={coin.name} size={24} />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#14213D] dark:text-white truncate max-w-[130px]">
                            {coin.name}
                          </div>
                          <div className="text-[11px] text-[#687386] dark:text-slate-400">
                            {coin.symbol} · #{coin.rank}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-medium text-[#14213D] dark:text-slate-200">
                      {formatPrice(coin.price, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#16A36A]">
                      {formatPercent(coin.percentChange24h)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400 hidden sm:table-cell">
                      {formatCompactCurrency(coin.marketCap, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400 hidden md:table-cell">
                      {formatCompactCurrency(coin.volume24h, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Top Losers */}
        <div className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="flex items-center justify-between border-b border-[#E5EAF2] px-5 py-3.5 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-[#14213D] dark:text-white">
                Top Losers (24h)
              </h2>
              <p className="text-xs text-[#687386] dark:text-slate-400">
                Strongest negative momentum setups
              </p>
            </div>
            <button
              onClick={() => navigate('losers')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#3861FB] hover:underline whitespace-nowrap"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F8FC] text-[#687386] dark:bg-slate-900/70 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Coin</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Price</th>
                  <th className="px-3 py-2.5 text-right font-semibold">24h %</th>
                  <th className="px-3 py-2.5 text-right font-semibold hidden sm:table-cell">Market Cap</th>
                  <th className="px-4 py-2.5 text-right font-semibold hidden md:table-cell">24h Vol</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
                {data.topLosers.map((coin) => (
                  <tr
                    key={coin.id}
                    onClick={() => navigate('coin', { coinId: coin.id })}
                    className="cursor-pointer hover:bg-[#F5F8FC]/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <CoinLogo logo={coin.logo} symbol={coin.symbol} name={coin.name} size={24} />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#14213D] dark:text-white truncate max-w-[130px]">
                            {coin.name}
                          </div>
                          <div className="text-[11px] text-[#687386] dark:text-slate-400">
                            {coin.symbol} · #{coin.rank}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-medium text-[#14213D] dark:text-slate-200">
                      {formatPrice(coin.price, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#E34D59]">
                      {formatPercent(coin.percentChange24h)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400 hidden sm:table-cell">
                      {formatCompactCurrency(coin.marketCap, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400 hidden md:table-cell">
                      {formatCompactCurrency(coin.volume24h, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* C1. Three Cross-Engine Intelligence Highlight Cards (Top 5 Qualifying Coins Each) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Accelerating Coins */}
        <div className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden flex flex-col justify-between dark:border-slate-800 dark:bg-[#111A2E]">
          <div>
            <div className="flex items-center justify-between border-b border-[#E5EAF2] px-4 py-3.5 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-bold text-[#14213D] dark:text-white">
                  Accelerating Coins
                </h2>
                <p className="text-[11px] text-[#687386] dark:text-slate-400">
                  Top 5 velocity shifts · 15m consecutive windows
                </p>
              </div>
              <button
                onClick={() =>
                  document
                    .getElementById('momentum-acceleration-section')
                    ?.scrollIntoView({ behavior: 'smooth' })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#3861FB] hover:underline whitespace-nowrap"
              >
                View All <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {data.acceleratingCoins.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#687386] dark:text-slate-400">
                Insufficient history — waiting for two consecutive 15m snapshots.
              </div>
            ) : (
              <div className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
                {data.acceleratingCoins.map((coin) => {
                  const acc = coin.acceleration!;
                  const isBull = (acc.accelerationPp ?? 0) >= 0;
                  return (
                    <button
                      key={coin.id}
                      onClick={() => navigate('coin', { coinId: coin.id })}
                      className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs hover:bg-[#F5F8FC]/85 dark:hover:bg-slate-800/40"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CoinLogo logo={coin.logo} symbol={coin.symbol} name={coin.name} size={22} />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#14213D] dark:text-white truncate">
                            {coin.name}{' '}
                            <span className="font-mono-num text-[11px] font-normal text-[#687386] dark:text-slate-400">
                              {coin.symbol}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#687386] dark:text-slate-400 truncate">
                            {coin.intelligence?.classification || acc.category}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono-num font-bold ${
                            isBull ? 'text-[#16A36A]' : 'text-[#E34D59]'
                          }`}
                        >
                          {isBull ? '+' : ''}
                          {acc.accelerationPp?.toFixed(2)} pp
                        </div>
                        <div className="font-mono-num text-[10px] text-[#687386] dark:text-slate-400">
                          {formatPercent(acc.previousReturnPct)} → {formatPercent(acc.currentReturnPct)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-[#E5EAF2] bg-[#F5F8FC]/60 px-4 py-2 text-[10px] text-[#687386] flex items-center justify-between dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
            <span>
              15m Window · {data.dataSource}
            </span>
            <span className="font-mono-num">
              {data.dataMode === 'live' ? 'Live' : data.dataMode === 'cached' ? 'Cached' : 'Stale'} · {formatRelativeTime(data.lastUpdated)}
            </span>
          </div>
        </div>

        {/* Card 2: Unusual Volume Coins */}
        <div className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden flex flex-col justify-between dark:border-slate-800 dark:bg-[#111A2E]">
          <div>
            <div className="flex items-center justify-between border-b border-[#E5EAF2] px-4 py-3.5 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-bold text-[#14213D] dark:text-white">
                  Unusual Volume Coins
                </h2>
                <p className="text-[11px] text-[#687386] dark:text-slate-400">
                  Top 5 spikes ≥1.5x · 1h comparable baseline
                </p>
              </div>
              <button
                onClick={() =>
                  document
                    .getElementById('unusual-volume-section')
                    ?.scrollIntoView({ behavior: 'smooth' })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#3861FB] hover:underline whitespace-nowrap"
              >
                View All <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {data.unusualVolumeCoins.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#687386] dark:text-slate-400">
                No assets currently exceed 1.5x baseline 1h volume.
              </div>
            ) : (
              <div className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
                {data.unusualVolumeCoins.map((coin) => {
                  const uv = coin.unusualVolume!;
                  const isBear = uv.patternClassification === 'Bearish Volume Expansion';
                  return (
                    <button
                      key={coin.id}
                      onClick={() => navigate('coin', { coinId: coin.id })}
                      className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs hover:bg-[#F5F8FC]/85 dark:hover:bg-slate-800/40"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CoinLogo logo={coin.logo} symbol={coin.symbol} name={coin.name} size={22} />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#14213D] dark:text-white truncate">
                            {coin.name}{' '}
                            <span className="font-mono-num text-[11px] font-normal text-[#687386] dark:text-slate-400">
                              {coin.symbol}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#687386] dark:text-slate-400 truncate">
                            {uv.detectionLevel} · {uv.patternClassification}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono-num font-bold ${
                            isBear
                              ? 'text-[#E34D59]'
                              : (uv.volumeRatio ?? 0) >= 3
                              ? 'text-[#3861FB]'
                              : 'text-[#16A36A]'
                          }`}
                        >
                          {uv.volumeRatio?.toFixed(2)}x
                        </div>
                        <div className="font-mono-num text-[10px] text-[#687386] dark:text-slate-400">
                          {formatPercent(uv.priceChangePct)} price
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-[#E5EAF2] bg-[#F5F8FC]/60 px-4 py-2 text-[10px] text-[#687386] flex items-center justify-between dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
            <span>
              1h Window · {data.dataSource}
            </span>
            <span className="font-mono-num">
              {data.dataMode === 'live' ? 'Live' : data.dataMode === 'cached' ? 'Cached' : 'Stale'} · {formatRelativeTime(data.lastUpdated)}
            </span>
          </div>
        </div>

        {/* Card 3: Early Momentum Opportunities */}
        <div className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden flex flex-col justify-between dark:border-slate-800 dark:bg-[#111A2E]">
          <div>
            <div className="flex items-center justify-between border-b border-[#E5EAF2] px-4 py-3.5 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-bold text-[#14213D] dark:text-white">
                  Early Momentum Opportunities
                </h2>
                <p className="text-[11px] text-[#687386] dark:text-slate-400">
                  Top 5 emerging setups · 15m multi-factor score
                </p>
              </div>
              <button
                onClick={() => navigate('early-momentum')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#3861FB] hover:underline whitespace-nowrap"
              >
                View All <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {data.earlyMomentumCoins.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#687386] dark:text-slate-400">
                Insufficient history for 15m early momentum classification.
              </div>
            ) : (
              <div className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
                {data.earlyMomentumCoins.map((coin) => {
                  const em = coin.earlyMomentum!;
                  const isBear = em.dominantDirection === 'Bearish';
                  const topScore = isBear ? em.earlyBearishScore : em.earlyBullishScore;
                  return (
                    <button
                      key={coin.id}
                      onClick={() => navigate('coin', { coinId: coin.id })}
                      className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs hover:bg-[#F5F8FC]/85 dark:hover:bg-slate-800/40"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CoinLogo logo={coin.logo} symbol={coin.symbol} name={coin.name} size={22} />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#14213D] dark:text-white truncate">
                            {coin.name}{' '}
                            <span className="font-mono-num text-[11px] font-normal text-[#687386] dark:text-slate-400">
                              {coin.symbol}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#687386] dark:text-slate-400 truncate">
                            {em.classification} · {em.liquidityStatus}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono-num font-bold ${
                            isBear ? 'text-[#E34D59]' : 'text-[#16A36A]'
                          }`}
                        >
                          {topScore !== null ? `${topScore}/100` : 'Insufficient Data'}
                        </div>
                        <div className="font-mono-num text-[10px] text-[#687386] dark:text-slate-400">
                          {em.volumeRatio !== null ? `${em.volumeRatio.toFixed(2)}x vol` : '—'} ·{' '}
                          {formatPercent(em.change15m)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-[#E5EAF2] bg-[#F5F8FC]/60 px-4 py-2 text-[10px] text-[#687386] flex items-center justify-between dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
            <span>
              15m Window · {data.dataSource}
            </span>
            <span className="font-mono-num">
              {data.dataMode === 'live' ? 'Live' : data.dataMode === 'cached' ? 'Cached' : 'Stale'} · {formatRelativeTime(data.lastUpdated)}
            </span>
          </div>
        </div>
      </section>

      {/* C2. Early Momentum Finder Widget */}
      <EarlyMomentumWidget />

      {/* D. Momentum Acceleration Scanner */}
      <div id="momentum-acceleration-section">
        <MomentumAccelerationWidget />
      </div>

      {/* E. Unusual Volume Scanner */}
      <div id="unusual-volume-section">
        <UnusualVolumeWidget />
      </div>

      {/* F. Trending Coins */}
      <section className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="flex items-center justify-between border-b border-[#E5EAF2] px-5 py-3.5 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-[#14213D] dark:text-white">
              Trending & High-Velocity Cryptocurrencies
            </h2>
            <p className="text-xs text-[#687386] dark:text-slate-400">
              Assets combining high volume-to-cap turnover with active price expansion
            </p>
          </div>
          <button
            onClick={() => navigate('markets')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#3861FB] hover:underline whitespace-nowrap"
          >
            Explore All Markets <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F8FC] text-[#687386] dark:bg-slate-900/70 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Rank</th>
                <th className="px-3 py-2.5 font-semibold">Coin</th>
                <th className="px-3 py-2.5 font-semibold">Sector</th>
                <th className="px-3 py-2.5 text-right font-semibold">Price</th>
                <th className="px-3 py-2.5 text-right font-semibold">24h Change</th>
                <th className="px-3 py-2.5 text-right font-semibold">Market Cap</th>
                <th className="px-3 py-2.5 text-right font-semibold">24h Volume</th>
                <th className="px-4 py-2.5 text-right font-semibold">Watch</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
              {data.trendingCoins.map((coin) => {
                const starred = isCoinWatchlisted(coin.id);
                return (
                  <tr
                    key={coin.id}
                    onClick={() => navigate('coin', { coinId: coin.id })}
                    className="cursor-pointer hover:bg-[#F5F8FC]/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-2.5 font-mono-num text-[#687386] dark:text-slate-400">
                      #{coin.rank}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <CoinLogo logo={coin.logo} symbol={coin.symbol} name={coin.name} size={24} />
                        <div>
                          <span className="font-semibold text-[#14213D] dark:text-white">
                            {coin.name}
                          </span>
                          <span className="ml-1.5 text-[11px] font-medium text-[#687386] dark:text-slate-400">
                            {coin.symbol}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[#687386] dark:text-slate-400">
                      {coin.sector}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-medium text-[#14213D] dark:text-slate-200">
                      {formatPrice(coin.price, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono-num font-semibold ${
                        (coin.percentChange24h ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                      }`}
                    >
                      {formatPercent(coin.percentChange24h)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400">
                      {formatCompactCurrency(coin.marketCap, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400">
                      {formatCompactCurrency(coin.volume24h, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td
                      className="px-4 py-2.5 text-right"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCoinWatchlist(coin.id);
                      }}
                    >
                      <button
                        aria-label="Toggle watchlist"
                        className={`rounded p-1 hover:bg-[#EAF1FF] dark:hover:bg-slate-800 ${
                          starred ? 'text-amber-500' : 'text-[#687386] dark:text-slate-500'
                        }`}
                      >
                        <Star className={`h-4 w-4 ${starred ? 'fill-amber-500' : ''}`} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
