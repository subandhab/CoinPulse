import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, HelpCircle, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type {
  CoinMarketItem,
  UnusualVolumeFilters,
  VolumeThresholds,
  VolumeWindow,
} from '../types/market.ts';
import { ALL_SECTORS, VOLUME_WINDOWS } from '../types/market.ts';
import {
  formatCompactCurrency,
  formatPercent,
  formatPrice,
  formatRelativeTime,
} from '../utils/format.ts';
import { CoinLogo } from './CoinLogo.tsx';
import { fetchJson } from '../utils/api.ts';

interface VolumeScannerResponse {
  items: CoinMarketItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: {
    extremeVolume: number;
    unusualVolume: number;
    highVolume: number;
    elevatedVolume: number;
    bullishExpansion: number;
    bearishExpansion: number;
    positiveDivergence: number;
    weakeningVolume: number;
    insufficientHistory: number;
  };
  window: VolumeWindow;
  thresholds: VolumeThresholds;
  dataMode?: string;
  dataSource?: string;
  dataQualityStatus?: string;
  snapshotIntervalSec: number;
  lastCollectionAt: string | null;
  lastUpdated: string;
}

const DEFAULT_THRESHOLDS: VolumeThresholds = {
  elevatedMin: 1.5,
  highMin: 2.0,
  unusualMin: 3.0,
  extremeMin: 5.0,
};

export const UnusualVolumeWidget: React.FC = () => {
  const {
    provider,
    currency,
    btcPriceUsd,
    ethPriceUsd,
    navigate,
    systemStatus,
  } = useApp();

  const [filters, setFilters] = useState<UnusualVolumeFilters>({
    rankMode: 'top500',
    rankMin: 1,
    rankMax: 500,
    window: '1h',
    minVolumeRatio: null,
    customMinWindowVolume: null,
    minVolume24h: null,
    minMarketCap: null,
    sector: '',
    patternFilter: 'all',
    thresholds: DEFAULT_THRESHOLDS,
  });

  const [customRatioMode, setCustomRatioMode] = useState(false);
  const [showCustomConfig, setShowCustomConfig] = useState(false);
  const [showFormula, setShowFormula] = useState(false);
  const [data, setData] = useState<VolumeScannerResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadVolumeScan = useCallback(async () => {
    if (!systemStatus) return;
    if (!systemStatus.feedConfigured) {
      setLoading(false);
      setError('Live market feed requires CMC_API_KEY to be configured in your server environment secrets.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const json = await fetchJson<VolumeScannerResponse>('/api/volume-scanner', {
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
      setError(err instanceof Error ? err.message : 'Unable to load Unusual Volume Scanner');
    } finally {
      setLoading(false);
    }
  }, [provider, filters, page, systemStatus]);

  useEffect(() => {
    void loadVolumeScan();
  }, [loadVolumeScan, systemStatus?.lastCollectionAt]);

  const activeWinLabel =
    VOLUME_WINDOWS.find((w) => w.key === filters.window)?.key || filters.window;

  const thr = filters.thresholds || DEFAULT_THRESHOLDS;

  const ratioToneClass = (ratio: number | null | undefined, pattern?: string) => {
    if (ratio === null || ratio === undefined) return 'text-[#687386] dark:text-slate-400';
    if (pattern === 'Bearish Volume Expansion') return 'text-[#E34D59] dark:text-rose-400';
    if (ratio >= thr.extremeMin) return 'text-[#3861FB] dark:text-blue-400';
    if (ratio >= thr.unusualMin) return 'text-[#16A36A] dark:text-emerald-400';
    if (ratio >= thr.elevatedMin) return 'text-[#14213D] dark:text-white';
    return 'text-[#687386] dark:text-slate-400';
  };

  return (
    <section className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5EAF2] px-5 py-4 dark:border-slate-800">
        <div>
          <h2 className="text-base font-bold text-[#14213D] dark:text-white">
            Unusual Volume Scanner
          </h2>
          <p className="mt-0.5 text-xs text-[#687386] dark:text-slate-400">
            Compares equal-duration {activeWinLabel} trading volume against historical comparable windows &amp; same-time-of-day baselines
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowCustomConfig((v) => !v)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-2.5 text-xs font-medium text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#3861FB]" />
            Thresholds &amp; Custom Vol
          </button>

          <button
            onClick={() => setShowFormula((v) => !v)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-2.5 text-xs font-medium text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#3861FB]" />
            Methodology
          </button>

          <button
            onClick={() => void loadVolumeScan()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5EAF2] bg-white text-[#687386] hover:text-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            title="Refresh Unusual Volume Scanner"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Methodology Panel */}
      {showFormula && (
        <div className="border-b border-[#E5EAF2] bg-[#EAF1FF]/45 px-5 py-3 text-xs text-[#14213D] dark:border-slate-800 dark:bg-blue-950/30 dark:text-slate-200 space-y-1">
          <div className="font-semibold">
            Unusual Volume Ratio &amp; Participation Methodology (Research Indicator)
          </div>
          <p className="text-[#687386] dark:text-slate-300 leading-relaxed">
            <code className="font-mono text-[11px]">
              Volume Ratio = Current Window Volume / Average Comparable Window Volume
            </code>{' '}
            and{' '}
            <code className="font-mono text-[11px]">
              Volume Increase (%) = ((Current − Average) / Average) × 100
            </code>
            . Current {activeWinLabel} activity is compared strictly against equal-duration {activeWinLabel} historical samples (never mixed with raw 24h totals), with 1.5x weighting applied to same-UTC-time-of-day observations when multi-day history is available. Initial analytical levels: Normal (&lt;{thr.elevatedMin}x), Elevated ({thr.elevatedMin}x–{thr.highMin}x), High ({thr.highMin}x–{thr.unusualMin}x), Unusual ({thr.unusualMin}x–{thr.extremeMin}x), Extreme (≥{thr.extremeMin}x). Patterns are research observations, not financial advice or guaranteed buy/sell signals.
          </p>
        </div>
      )}

      {/* Pattern Quick-Filter Summary Strip */}
      {data?.summary && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-[#E5EAF2] bg-[#F5F8FC]/70 px-5 py-2.5 text-[11px] dark:border-slate-800 dark:bg-slate-900/50">
          <button
            onClick={() => {
              setFilters((f) => ({
                ...f,
                patternFilter: f.patternFilter === 'bullish_expansion' ? 'all' : 'bullish_expansion',
              }));
              setPage(1);
            }}
            className={`hover:underline text-left ${
              filters.patternFilter === 'bullish_expansion' ? 'font-bold underline' : ''
            }`}
          >
            <span className="text-[#687386] dark:text-slate-400">Bullish Expansion:</span>{' '}
            <strong className="font-mono-num text-[#16A36A]">{data.summary.bullishExpansion}</strong>
          </button>

          <button
            onClick={() => {
              setFilters((f) => ({
                ...f,
                patternFilter: f.patternFilter === 'bearish_expansion' ? 'all' : 'bearish_expansion',
              }));
              setPage(1);
            }}
            className={`hover:underline text-left ${
              filters.patternFilter === 'bearish_expansion' ? 'font-bold underline' : ''
            }`}
          >
            <span className="text-[#687386] dark:text-slate-400">Bearish Expansion:</span>{' '}
            <strong className="font-mono-num text-[#E34D59]">{data.summary.bearishExpansion}</strong>
          </button>

          <button
            onClick={() => {
              setFilters((f) => ({
                ...f,
                patternFilter: f.patternFilter === 'positive_divergence' ? 'all' : 'positive_divergence',
              }));
              setPage(1);
            }}
            className={`hover:underline text-left ${
              filters.patternFilter === 'positive_divergence' ? 'font-bold underline' : ''
            }`}
          >
            <span className="text-[#687386] dark:text-slate-400">Positive Divergence:</span>{' '}
            <strong className="font-mono-num text-[#3861FB]">{data.summary.positiveDivergence}</strong>
          </button>

          <button
            onClick={() => {
              setFilters((f) => ({
                ...f,
                patternFilter: f.patternFilter === 'extreme_volume' ? 'all' : 'extreme_volume',
              }));
              setPage(1);
            }}
            className={`hover:underline text-left ${
              filters.patternFilter === 'extreme_volume' ? 'font-bold underline' : ''
            }`}
          >
            <span className="text-[#687386] dark:text-slate-400">Extreme Volume (≥{thr.extremeMin}x):</span>{' '}
            <strong className="font-mono-num text-[#14213D] dark:text-white">{data.summary.extremeVolume}</strong>
          </button>

          <button
            onClick={() => {
              setFilters((f) => ({
                ...f,
                patternFilter: f.patternFilter === 'weakening_volume' ? 'all' : 'weakening_volume',
              }));
              setPage(1);
            }}
            className={`hover:underline text-left ${
              filters.patternFilter === 'weakening_volume' ? 'font-bold underline' : ''
            }`}
          >
            <span className="text-[#687386] dark:text-slate-400">Weakening Volume:</span>{' '}
            <strong className="font-mono-num text-[#687386] dark:text-slate-300">{data.summary.weakeningVolume}</strong>
          </button>

          {filters.patternFilter !== 'all' && (
            <button
              onClick={() => {
                setFilters((f) => ({ ...f, patternFilter: 'all' }));
                setPage(1);
              }}
              className="font-semibold text-[#3861FB] hover:underline"
            >
              Clear pattern
            </button>
          )}
        </div>
      )}

      {/* Primary Filters Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 border-b border-[#E5EAF2] px-5 py-3 dark:border-slate-800">
        {/* Ranking */}
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#687386]">Market Rank</label>
          <select
            value={filters.rankMode}
            onChange={(e) => {
              setFilters((f) => ({
                ...f,
                rankMode: e.target.value as UnusualVolumeFilters['rankMode'],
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

        {/* Timeframe */}
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#687386]">Timeframe</label>
          <select
            value={filters.window}
            onChange={(e) => {
              setFilters((f) => ({ ...f, window: e.target.value as VolumeWindow }));
              setPage(1);
            }}
            className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            {VOLUME_WINDOWS.map((w) => (
              <option key={w.key} value={w.key}>
                {w.label}
              </option>
            ))}
          </select>
        </div>

        {/* Min Volume Ratio */}
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#687386]">Min Vol Ratio</label>
          <select
            value={customRatioMode ? 'custom' : String(filters.minVolumeRatio ?? '')}
            onChange={(e) => {
              if (e.target.value === 'custom') {
                setCustomRatioMode(true);
                setShowCustomConfig(true);
                return;
              }
              setCustomRatioMode(false);
              setFilters((f) => ({
                ...f,
                minVolumeRatio: e.target.value ? Number(e.target.value) : null,
              }));
              setPage(1);
            }}
            className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="">Any Ratio</option>
            <option value="1.5">≥ 1.5x (Elevated)</option>
            <option value="2">≥ 2.0x (High)</option>
            <option value="3">≥ 3.0x (Unusual)</option>
            <option value="5">≥ 5.0x (Extreme)</option>
            <option value="custom">Custom Ratio...</option>
          </select>
        </div>

        {/* Min 24h Trading Volume */}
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
            <option value="">Any 24h Vol</option>
            <option value="500000">$500K+</option>
            <option value="1000000">$1M+</option>
            <option value="10000000">$10M+</option>
            <option value="50000000">$50M+</option>
            <option value="100000000">$100M+</option>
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

        {/* Pattern / Classification */}
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-[#687386]">Pattern Filter</label>
          <select
            value={filters.patternFilter}
            onChange={(e) => {
              setFilters((f) => ({
                ...f,
                patternFilter: e.target.value as UnusualVolumeFilters['patternFilter'],
              }));
              setPage(1);
            }}
            className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="all">All Patterns</option>
            <option value="bullish_expansion">Bullish Volume Expansion</option>
            <option value="bearish_expansion">Bearish Volume Expansion</option>
            <option value="positive_divergence">Positive Volume Divergence</option>
            <option value="extreme_volume">Extreme Volume</option>
            <option value="weakening_volume">Weakening Volume</option>
          </select>
        </div>
      </div>

      {/* Custom Rank / Custom Volume Thresholds Sub-Row */}
      {(filters.rankMode === 'custom' || showCustomConfig || customRatioMode) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 border-b border-[#E5EAF2] bg-[#F5F8FC]/60 px-5 py-3 text-xs dark:border-slate-800 dark:bg-slate-900/40">
          {filters.rankMode === 'custom' && (
            <div className="flex items-center gap-2 lg:col-span-2">
              <div className="flex-1">
                <label className="mb-1 block text-[10px] text-[#687386]">Start Rank</label>
                <input
                  type="number"
                  min={1}
                  value={filters.rankMin}
                  onChange={(e) => {
                    setFilters((f) => ({ ...f, rankMin: Number(e.target.value) || 1 }));
                    setPage(1);
                  }}
                  className="h-7 w-full rounded border border-[#E5EAF2] bg-white px-2 font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="flex-1">
                <label className="mb-1 block text-[10px] text-[#687386]">End Rank</label>
                <input
                  type="number"
                  min={1}
                  value={filters.rankMax}
                  onChange={(e) => {
                    setFilters((f) => ({ ...f, rankMax: Number(e.target.value) || 1000 }));
                    setPage(1);
                  }}
                  className="h-7 w-full rounded border border-[#E5EAF2] bg-white px-2 font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-[10px] text-[#687386]">Custom Min Ratio (x)</label>
            <input
              type="number"
              step="0.1"
              min={0}
              placeholder="e.g. 2.5"
              value={filters.minVolumeRatio ?? ''}
              onChange={(e) => {
                setFilters((f) => ({
                  ...f,
                  minVolumeRatio: e.target.value ? Number(e.target.value) : null,
                }));
                setPage(1);
              }}
              className="h-7 w-full rounded border border-[#E5EAF2] bg-white px-2 font-mono-num dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-[10px] text-[#687386]">
              Min {activeWinLabel} Vol ($)
            </label>
            <input
              type="number"
              min={0}
              placeholder="e.g. 500000"
              value={filters.customMinWindowVolume ?? ''}
              onChange={(e) => {
                setFilters((f) => ({
                  ...f,
                  customMinWindowVolume: e.target.value ? Number(e.target.value) : null,
                }));
                setPage(1);
              }}
              className="h-7 w-full rounded border border-[#E5EAF2] bg-white px-2 font-mono-num dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div className="lg:col-span-2 grid grid-cols-4 gap-1.5">
            <div>
              <label className="mb-1 block text-[10px] text-[#687386]">Elev (x)</label>
              <input
                type="number"
                step="0.1"
                value={thr.elevatedMin}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    thresholds: { ...thr, elevatedMin: Number(e.target.value) || 1.5 },
                  }))
                }
                className="h-7 w-full rounded border border-[#E5EAF2] bg-white px-1.5 font-mono-num dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] text-[#687386]">High (x)</label>
              <input
                type="number"
                step="0.1"
                value={thr.highMin}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    thresholds: { ...thr, highMin: Number(e.target.value) || 2.0 },
                  }))
                }
                className="h-7 w-full rounded border border-[#E5EAF2] bg-white px-1.5 font-mono-num dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] text-[#687386]">Unus (x)</label>
              <input
                type="number"
                step="0.1"
                value={thr.unusualMin}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    thresholds: { ...thr, unusualMin: Number(e.target.value) || 3.0 },
                  }))
                }
                className="h-7 w-full rounded border border-[#E5EAF2] bg-white px-1.5 font-mono-num dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] text-[#687386]">Extr (x)</label>
              <input
                type="number"
                step="0.1"
                value={thr.extremeMin}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    thresholds: { ...thr, extremeMin: Number(e.target.value) || 5.0 },
                  }))
                }
                className="h-7 w-full rounded border border-[#E5EAF2] bg-white px-1.5 font-mono-num dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
        </div>
      )}

      {/* Results Table (All 11 Required Columns) */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F5F8FC] border-b border-[#E5EAF2] text-[#687386] dark:bg-slate-900/70 dark:border-slate-800 dark:text-slate-400">
            <tr>
              <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Coin</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Current Price</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                Price % ({activeWinLabel})
              </th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                Curr Vol ({activeWinLabel})
              </th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                Avg Hist Vol ({activeWinLabel})
              </th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Vol Ratio</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Vol Increase</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Market Cap</th>
              <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Sector</th>
              <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Classification &amp; Observation</th>
              <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
            {loading && !data ? (
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={11} className="px-4 py-3">
                    <div className="h-4 animate-pulse rounded bg-[#F5F8FC] dark:bg-slate-800" />
                  </td>
                </tr>
              ))
            ) : !data || data.items.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-4 py-10 text-center text-xs text-[#687386]">
                  {error || `No cryptocurrencies matched the active Unusual Volume filters for ${activeWinLabel}.`}
                </td>
              </tr>
            ) : (
              data.items.map((coin) => {
                const uv = coin.unusualVolume;
                const isInsufficient = !uv || uv.status !== 'valid' || uv.volumeRatio === null;
                const ratioVal = uv?.volumeRatio ?? 0;
                const ratioBarPct = Math.min(100, Math.round((ratioVal / Math.max(5, thr.extremeMin)) * 100));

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
                          <div className="font-semibold text-[#14213D] dark:text-white truncate max-w-[130px]">
                            {coin.name}
                          </div>
                          <div className="text-[11px] text-[#687386] dark:text-slate-400">
                            {coin.symbol} · #{coin.rank}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#14213D] dark:text-white whitespace-nowrap">
                      {formatPrice(coin.price, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono-num font-semibold whitespace-nowrap ${
                        uv?.priceChangePct === null || uv?.priceChangePct === undefined
                          ? 'text-[#687386]'
                          : uv.priceChangePct >= 0
                          ? 'text-[#16A36A]'
                          : 'text-[#E34D59]'
                      }`}
                    >
                      {uv?.priceChangePct === null || uv?.priceChangePct === undefined
                        ? '—'
                        : formatPercent(uv.priceChangePct)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-medium text-[#14213D] dark:text-slate-200 whitespace-nowrap">
                      {isInsufficient
                        ? 'Insufficient volume history'
                        : formatCompactCurrency(uv.currentWindowVolume, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400 whitespace-nowrap">
                      {isInsufficient
                        ? '—'
                        : formatCompactCurrency(uv.averageHistoricalVolume, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {isInsufficient ? (
                        <span className="text-[11px] text-[#687386]">—</span>
                      ) : (
                        <div className="inline-flex flex-col items-end gap-1">
                          <span className={`font-mono-num font-bold ${ratioToneClass(uv.volumeRatio, uv.patternClassification)}`}>
                            {uv.volumeRatio!.toFixed(2)}x
                          </span>
                          <div className="h-1 w-14 overflow-hidden rounded-full bg-[#E5EAF2] dark:bg-slate-800">
                            <div
                              style={{ width: `${ratioBarPct}%` }}
                              className={
                                uv.patternClassification === 'Bearish Volume Expansion'
                                  ? 'h-full bg-[#E34D59]'
                                  : ratioVal >= thr.extremeMin
                                  ? 'h-full bg-[#3861FB]'
                                  : ratioVal >= thr.elevatedMin
                                  ? 'h-full bg-[#16A36A]'
                                  : 'h-full bg-[#94A3B8]'
                              }
                            />
                          </div>
                        </div>
                      )}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono-num font-semibold whitespace-nowrap ${
                        isInsufficient || uv.volumeIncreasePct === null
                          ? 'text-[#687386]'
                          : uv.volumeIncreasePct >= 0
                          ? 'text-[#16A36A]'
                          : 'text-[#E34D59]'
                      }`}
                    >
                      {isInsufficient || uv.volumeIncreasePct === null
                        ? '—'
                        : formatPercent(uv.volumeIncreasePct)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-[#14213D] dark:text-slate-200 whitespace-nowrap">
                      {formatCompactCurrency(coin.marketCap, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td className="px-3 py-2.5 text-[#687386] dark:text-slate-400 whitespace-nowrap">
                      {coin.sector}
                    </td>
                    <td className="px-3 py-2.5 min-w-[210px]">
                      {isInsufficient ? (
                        <span className="text-[11px] text-[#687386] dark:text-slate-400">
                          Insufficient volume history
                        </span>
                      ) : (
                        <div>
                          <div className="text-[11px] font-semibold text-[#14213D] dark:text-white">
                            <span
                              className={
                                uv.detectionLevel === 'Extreme Volume'
                                  ? 'text-[#3861FB]'
                                  : uv.detectionLevel === 'Unusual Volume' || uv.detectionLevel === 'High Volume'
                                  ? 'text-[#16A36A]'
                                  : ''
                              }
                            >
                              {uv.detectionLevel}
                            </span>
                            {' · '}
                            <span
                              className={
                                uv.patternClassification === 'Bullish Volume Expansion'
                                  ? 'text-[#16A36A]'
                                  : uv.patternClassification === 'Bearish Volume Expansion'
                                  ? 'text-[#E34D59]'
                                  : uv.patternClassification === 'Positive Volume Divergence'
                                  ? 'text-[#3861FB]'
                                  : 'text-[#687386] dark:text-slate-400'
                              }
                            >
                              {uv.patternClassification}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#687386] dark:text-slate-400 truncate max-w-[250px]">
                            {uv.priceVolumeObservation}
                          </div>
                        </div>
                      )}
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
