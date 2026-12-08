import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, HelpCircle, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type {
  AccelerationFilters,
  AccelerationWindow,
  CoinMarketItem,
} from '../types/market.ts';
import { ACCELERATION_WINDOWS, ALL_SECTORS } from '../types/market.ts';
import {
  formatCompactCurrency,
  formatPercent,
  formatPrice,
  formatRelativeTime,
} from '../utils/format.ts';
import { CoinLogo } from './CoinLogo.tsx';
import { fetchJson } from '../utils/api.ts';

interface AccelerationResponse {
  items: CoinMarketItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: {
    strongBullish: number;
    earlyBullish: number;
    strongBearish: number;
    earlyBearish: number;
    decelerating: number;
    neutral: number;
    insufficientHistory: number;
  };
  window: AccelerationWindow;
  minAccelerationPp: number;
  dataMode?: string;
  dataSource?: string;
  dataQualityStatus?: string;
  cmcRefreshIntervalSec: number;
  snapshotIntervalSec: number;
  lastCollectionAt: string | null;
  lastUpdated: string;
}

export const MomentumAccelerationWidget: React.FC = () => {
  const {
    provider,
    currency,
    btcPriceUsd,
    ethPriceUsd,
    navigate,
    systemStatus,
  } = useApp();

  const [filters, setFilters] = useState<AccelerationFilters>({
    rankMode: 'top500',
    rankMin: 1,
    rankMax: 500,
    window: '15m',
    minAccelerationPp: 0.25,
    sector: '',
    minMarketCap: null,
    minVolume24h: null,
    minLiquidityRatio: null,
    direction: 'all',
    category: 'all',
  });

  const [data, setData] = useState<AccelerationResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFormula, setShowFormula] = useState(false);

  const loadAcceleration = useCallback(async () => {
    if (!systemStatus) return;
    if (!systemStatus.feedConfigured) {
      setLoading(false);
      setError('Live market feed requires CMC_API_KEY to be configured in your server environment secrets.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const json = await fetchJson<AccelerationResponse>('/api/acceleration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          filters,
          page,
          pageSize: 10,
        }),
      });
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Momentum Acceleration Scanner');
    } finally {
      setLoading(false);
    }
  }, [provider, filters, page, systemStatus]);

  // Reload whenever filters change or a new snapshot batch arrives
  useEffect(() => {
    void loadAcceleration();
  }, [loadAcceleration, systemStatus?.lastCollectionAt]);

  const activeWinLabel =
    ACCELERATION_WINDOWS.find((w) => w.key === filters.window)?.key || filters.window;

  const formatPp = (val: number | null | undefined) => {
    if (val === null || val === undefined || !Number.isFinite(val)) return 'Insufficient history';
    const sign = val > 0 ? '+' : '';
    return `${sign}${val.toFixed(2)} pp`;
  };

  return (
    <section className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5EAF2] px-5 py-4 dark:border-slate-800">
        <div>
          <h2 className="text-base font-bold text-[#14213D] dark:text-white">
            Momentum Acceleration Scanner
          </h2>
          <p className="mt-0.5 text-xs text-[#687386] dark:text-slate-400">
            Detects developing upward &amp; downward velocity shifts across consecutive equal-length {activeWinLabel} UTC windows
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Direction Segmented Control */}
          <div className="inline-flex rounded-lg bg-[#F5F8FC] p-0.5 text-xs dark:bg-slate-900">
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'bullish', label: 'Bullish' },
                { key: 'bearish', label: 'Bearish' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                onClick={() => {
                  setFilters((f) => ({ ...f, direction: opt.key, category: 'all' }));
                  setPage(1);
                }}
                className={`rounded-md px-2.5 py-1 font-semibold transition-colors whitespace-nowrap ${
                  filters.direction === opt.key
                    ? opt.key === 'bullish'
                      ? 'bg-white text-[#16A36A] shadow-xs dark:bg-slate-800'
                      : opt.key === 'bearish'
                      ? 'bg-white text-[#E34D59] shadow-xs dark:bg-slate-800'
                      : 'bg-white text-[#3861FB] shadow-xs dark:bg-slate-800 dark:text-blue-400'
                    : 'text-[#687386] hover:text-[#14213D] dark:text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setShowFormula((v) => !v)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-2.5 text-xs font-medium text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#3861FB]" />
            Formula
          </button>

          <button
            onClick={() => void loadAcceleration()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5EAF2] bg-white text-[#687386] hover:text-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            title="Refresh Acceleration Scanner"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Reproducible Formula & Cadence Documentation */}
      {showFormula && (
        <div className="border-b border-[#E5EAF2] bg-[#EAF1FF]/45 px-5 py-3 text-xs text-[#14213D] dark:border-slate-800 dark:bg-blue-950/30 dark:text-slate-200">
          <div className="font-semibold mb-1">
            Momentum Acceleration Formula &amp; Snapshot Safeguards
          </div>
          <p className="text-[#687386] dark:text-slate-300 leading-relaxed">
            <code className="font-mono text-[11px]">
              Acceleration (pp) = Current Window Return (%) − Previous Window Return (%)
            </code>
            . For a {activeWinLabel} comparison, CoinPulse compares the current window (
            {activeWinLabel} ago to now) against the equal-length preceding window (
            {2 * (ACCELERATION_WINDOWS.find((w) => w.key === filters.window)?.minutes || 15)}m to{' '}
            {activeWinLabel} ago) using UTC snapshots. Both windows must have distinct, non-stale snapshots spaced by at least 40% of the window; missing intervals report{' '}
            <em>Insufficient history</em>. Note: Market ticker quotes update roughly every{' '}
            {data?.cmcRefreshIntervalSec ?? 60}s (snapshot interval {data?.snapshotIntervalSec ?? 60}s).
          </p>
        </div>
      )}

      {/* Category Summary Strip */}
      {data?.summary && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-[#E5EAF2] bg-[#F5F8FC]/70 px-5 py-2.5 text-[11px] dark:border-slate-800 dark:bg-slate-900/50">
          <button
            onClick={() => {
              setFilters((f) => ({ ...f, category: 'Strong Bullish Acceleration', direction: 'all' }));
              setPage(1);
            }}
            className="hover:underline text-left"
          >
            <span className="text-[#687386] dark:text-slate-400">Strong Bullish:</span>{' '}
            <strong className="font-mono-num text-[#16A36A]">{data.summary.strongBullish}</strong>
          </button>
          <button
            onClick={() => {
              setFilters((f) => ({ ...f, category: 'Early Bullish Acceleration', direction: 'all' }));
              setPage(1);
            }}
            className="hover:underline text-left"
          >
            <span className="text-[#687386] dark:text-slate-400">Early Bullish:</span>{' '}
            <strong className="font-mono-num text-[#16A36A]">{data.summary.earlyBullish}</strong>
          </button>
          <button
            onClick={() => {
              setFilters((f) => ({ ...f, category: 'Strong Bearish Acceleration', direction: 'all' }));
              setPage(1);
            }}
            className="hover:underline text-left"
          >
            <span className="text-[#687386] dark:text-slate-400">Strong Bearish:</span>{' '}
            <strong className="font-mono-num text-[#E34D59]">{data.summary.strongBearish}</strong>
          </button>
          <button
            onClick={() => {
              setFilters((f) => ({ ...f, category: 'Early Bearish Acceleration', direction: 'all' }));
              setPage(1);
            }}
            className="hover:underline text-left"
          >
            <span className="text-[#687386] dark:text-slate-400">Early Bearish:</span>{' '}
            <strong className="font-mono-num text-[#E34D59]">{data.summary.earlyBearish}</strong>
          </button>
          <button
            onClick={() => {
              setFilters((f) => ({ ...f, category: 'Decelerating', direction: 'all' }));
              setPage(1);
            }}
            className="hover:underline text-left"
          >
            <span className="text-[#687386] dark:text-slate-400">Decelerating:</span>{' '}
            <strong className="font-mono-num text-[#14213D] dark:text-slate-200">{data.summary.decelerating}</strong>
          </button>
          {filters.category !== 'all' && (
            <button
              onClick={() => {
                setFilters((f) => ({ ...f, category: 'all' }));
                setPage(1);
              }}
              className="font-semibold text-[#3861FB] hover:underline"
            >
              Clear category
            </button>
          )}
        </div>
      )}

      {/* Filter Bar (All Required Filters) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 border-b border-[#E5EAF2] px-5 py-3 dark:border-slate-800">
        {/* Rank */}
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#687386]">Market Rank</label>
          <select
            value={filters.rankMode}
            onChange={(e) => {
              setFilters((f) => ({
                ...f,
                rankMode: e.target.value as AccelerationFilters['rankMode'],
              }));
              setPage(1);
            }}
            className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="top100">Top 100</option>
            <option value="top200">Top 200</option>
            <option value="top300">Top 300</option>
            <option value="top400">Top 400</option>
            <option value="top500">Top 500</option>
            <option value="top750">Top 750</option>
            <option value="top1000">Top 1000</option>
            <option value="custom">Custom</option>
          </select>
        </div>

        {/* Comparison Window */}
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#687386]">Window</label>
          <select
            value={filters.window}
            onChange={(e) => {
              setFilters((f) => ({ ...f, window: e.target.value as AccelerationWindow }));
              setPage(1);
            }}
            className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            {ACCELERATION_WINDOWS.map((w) => (
              <option key={w.key} value={w.key}>
                {w.label}
              </option>
            ))}
          </select>
        </div>

        {/* Min Acceleration Threshold */}
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#687386]">Min Accel (pp)</label>
          <select
            value={String(filters.minAccelerationPp)}
            onChange={(e) => {
              setFilters((f) => ({ ...f, minAccelerationPp: Number(e.target.value) }));
              setPage(1);
            }}
            className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="0">Any (≥ 0 pp)</option>
            <option value="0.25">≥ 0.25 pp</option>
            <option value="0.5">≥ 0.50 pp</option>
            <option value="1">≥ 1.00 pp</option>
            <option value="2">≥ 2.00 pp</option>
            <option value="5">≥ 5.00 pp</option>
          </select>
        </div>

        {/* Sector */}
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#687386]">Sector</label>
          <select
            value={filters.sector}
            onChange={(e) => {
              setFilters((f) => ({ ...f, sector: e.target.value }));
              setPage(1);
            }}
            className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="">All Sectors</option>
            {ALL_SECTORS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {/* Min Market Cap */}
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#687386]">Min Market Cap</label>
          <select
            value={filters.minMarketCap ?? ''}
            onChange={(e) => {
              setFilters((f) => ({
                ...f,
                minMarketCap: e.target.value ? Number(e.target.value) : null,
              }));
              setPage(1);
            }}
            className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="">Any Cap</option>
            <option value="10000000">$10M+</option>
            <option value="50000000">$50M+</option>
            <option value="250000000">$250M+</option>
            <option value="1000000000">$1B+</option>
            <option value="10000000000">$10B+</option>
          </select>
        </div>

        {/* Min 24h Volume */}
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#687386]">Min 24h Vol</label>
          <select
            value={filters.minVolume24h ?? ''}
            onChange={(e) => {
              setFilters((f) => ({
                ...f,
                minVolume24h: e.target.value ? Number(e.target.value) : null,
              }));
              setPage(1);
            }}
            className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="">Any Vol</option>
            <option value="500000">$500K+</option>
            <option value="1000000">$1M+</option>
            <option value="10000000">$10M+</option>
            <option value="50000000">$50M+</option>
            <option value="100000000">$100M+</option>
          </select>
        </div>

        {/* Min Liquidity (Vol/Cap) */}
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#687386]">Min Liquidity</label>
          <select
            value={filters.minLiquidityRatio ?? ''}
            onChange={(e) => {
              setFilters((f) => ({
                ...f,
                minLiquidityRatio: e.target.value ? Number(e.target.value) : null,
              }));
              setPage(1);
            }}
            className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="">Any Ratio</option>
            <option value="0.01">Vol/Cap ≥ 1%</option>
            <option value="0.03">Vol/Cap ≥ 3%</option>
            <option value="0.05">Vol/Cap ≥ 5%</option>
            <option value="0.10">Vol/Cap ≥ 10%</option>
          </select>
        </div>

        {/* Category */}
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#687386]">Category</label>
          <select
            value={filters.category}
            onChange={(e) => {
              setFilters((f) => ({
                ...f,
                category: e.target.value as AccelerationFilters['category'],
              }));
              setPage(1);
            }}
            className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="all">All Categories</option>
            <option value="Strong Bullish Acceleration">Strong Bullish</option>
            <option value="Early Bullish Acceleration">Early Bullish</option>
            <option value="Strong Bearish Acceleration">Strong Bearish</option>
            <option value="Early Bearish Acceleration">Early Bearish</option>
            <option value="Decelerating">Decelerating</option>
            <option value="Neutral">Neutral</option>
          </select>
        </div>
      </div>

      {/* Custom Rank Sub-Row */}
      {filters.rankMode === 'custom' && (
        <div className="flex items-center gap-3 border-b border-[#E5EAF2] px-5 py-2.5 text-xs dark:border-slate-800">
          <span className="text-[#687386]">Custom Rank Range:</span>
          <input
            type="number"
            min={1}
            value={filters.rankMin}
            onChange={(e) => {
              setFilters((f) => ({ ...f, rankMin: Number(e.target.value) || 1 }));
              setPage(1);
            }}
            className="h-7 w-20 rounded border border-[#E5EAF2] px-2 font-mono-num dark:border-slate-700 dark:bg-slate-900"
          />
          <span>to</span>
          <input
            type="number"
            min={1}
            value={filters.rankMax}
            onChange={(e) => {
              setFilters((f) => ({ ...f, rankMax: Number(e.target.value) || 1000 }));
              setPage(1);
            }}
            className="h-7 w-20 rounded border border-[#E5EAF2] px-2 font-mono-num dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
      )}

      {/* Results Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F5F8FC] border-b border-[#E5EAF2] text-[#687386] dark:bg-slate-900/70 dark:border-slate-800 dark:text-slate-400">
            <tr>
              <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Coin</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Current Price</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                Prev ({activeWinLabel})
              </th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                Curr ({activeWinLabel})
              </th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Acceleration</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">24h Volume</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Market Cap</th>
              <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Momentum Direction</th>
              <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
            {loading && !data ? (
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={9} className="px-4 py-3">
                    <div className="h-4 animate-pulse rounded bg-[#F5F8FC] dark:bg-slate-800" />
                  </td>
                </tr>
              ))
            ) : !data || data.items.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-xs text-[#687386]">
                  {error || `No cryptocurrencies matched the current Momentum Acceleration filters for ${activeWinLabel}.`}
                </td>
              </tr>
            ) : (
              data.items.map((coin) => {
                const acc = coin.acceleration;
                const isInsufficient = !acc || acc.status !== 'valid' || acc.accelerationPp === null;
                const isBull = !isInsufficient && (acc.accelerationPp ?? 0) > 0;
                const isBear = !isInsufficient && (acc.accelerationPp ?? 0) < 0;
                const dirClass = isInsufficient
                  ? 'text-[#687386] dark:text-slate-400'
                  : isBull
                  ? 'text-[#16A36A] dark:text-emerald-400'
                  : isBear
                  ? 'text-[#E34D59] dark:text-rose-400'
                  : 'text-[#687386] dark:text-slate-400';

                return (
                  <tr
                    key={coin.id}
                    onClick={() => navigate('coin', { coinId: coin.id })}
                    className="cursor-pointer hover:bg-[#F5F8FC]/85 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <CoinLogo logo={coin.logo} symbol={coin.symbol} name={coin.name} size={24} />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#14213D] dark:text-white truncate max-w-[140px]">
                            {coin.name}
                          </div>
                          <div className="text-[11px] text-[#687386] dark:text-slate-400">
                            {coin.symbol} · #{coin.rank} · {coin.sector}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#14213D] dark:text-white whitespace-nowrap">
                      {formatPrice(coin.price, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono-num whitespace-nowrap ${
                        acc?.previousReturnPct === null || acc?.previousReturnPct === undefined
                          ? 'text-[#687386]'
                          : acc.previousReturnPct >= 0
                          ? 'text-[#16A36A]'
                          : 'text-[#E34D59]'
                      }`}
                    >
                      {acc?.previousReturnPct === null || acc?.previousReturnPct === undefined
                        ? 'Insufficient history'
                        : formatPercent(acc.previousReturnPct)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono-num font-medium whitespace-nowrap ${
                        acc?.currentReturnPct === null || acc?.currentReturnPct === undefined
                          ? 'text-[#687386]'
                          : acc.currentReturnPct >= 0
                          ? 'text-[#16A36A]'
                          : 'text-[#E34D59]'
                      }`}
                    >
                      {acc?.currentReturnPct === null || acc?.currentReturnPct === undefined
                        ? 'Insufficient history'
                        : formatPercent(acc.currentReturnPct)}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-mono-num font-bold whitespace-nowrap ${dirClass}`}>
                      {formatPp(acc?.accelerationPp)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400 whitespace-nowrap">
                      {formatCompactCurrency(coin.volume24h, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-[#14213D] dark:text-slate-200 whitespace-nowrap">
                      {formatCompactCurrency(coin.marketCap, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td className={`px-3 py-2.5 font-semibold whitespace-nowrap ${dirClass}`}>
                      {acc?.category || 'Insufficient history'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400 whitespace-nowrap">
                      {formatRelativeTime(coin.lastUpdated)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer / Pagination */}
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF2] px-5 py-3 text-xs text-[#687386] dark:border-slate-800 dark:text-slate-400">
          <span>
            Matched <strong className="font-mono-num text-[#14213D] dark:text-white">{data.totalCount}</strong> assets · Window {activeWinLabel} · {data.dataSource || 'CoinPulse Market Engine'} ·{' '}
            <strong className="text-[#14213D] dark:text-slate-200">{data.dataQualityStatus || 'Live'}</strong> · Updated{' '}
            <span className="font-mono-num">{data.lastUpdated.slice(11, 19)}Z</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-7 items-center gap-1 rounded border border-[#E5EAF2] px-2.5 disabled:opacity-40 dark:border-slate-700"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="font-mono-num">
              Page {data.page} of {data.totalPages}
            </span>
            <button
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
              className="inline-flex h-7 items-center gap-1 rounded border border-[#E5EAF2] px-2.5 disabled:opacity-40 dark:border-slate-700"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
