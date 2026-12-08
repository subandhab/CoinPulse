import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Filter,
  HelpCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { CoinLogo } from '../components/CoinLogo.tsx';
import { useApp } from '../context/AppContext.tsx';
import type { CoinMarketItem, EarlyMomentumFilters } from '../types/market.ts';
import { ALL_SECTORS } from '../types/market.ts';
import { formatPercent, formatPrice, formatRelativeTime } from '../utils/format.ts';
import { fetchJson } from '../utils/api.ts';

interface EarlyMomentumResponse {
  items: CoinMarketItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  tab: 'bullish' | 'bearish';
  timeframe: EarlyMomentumFilters['timeframe'];
  summary: {
    strongDevelopingBullish: number;
    emergingBullish: number;
    strongDevelopingBearish: number;
    emergingBearish: number;
    weakening: number;
    neutral: number;
    insufficientData: number;
  };
  detectedAtUtc: string;
  dataMode: 'live' | 'cached' | 'stale';
  source: string;
  dataSource?: string;
  dataQualityStatus?: string;
}

const DEFAULT_EARLY_FILTERS: EarlyMomentumFilters = {
  rankMode: 'top500',
  rankMin: 1,
  rankMax: 500,
  timeframe: '15m',
  sectors: [],
  marketCapTier: 'all',
  marketCapMin: null,
  marketCapMax: null,
  minVolume24h: null,
  minVolumeRatio: null,
  minEarlyScore: null,
  liquidityTier: 'adequate',
  minVolMcapRatio: null,
  directionFilter: 'tab',
  classificationFilter: 'all',
  excludeStablecoins: true,
  excludeWrapped: true,
  minPriceMovePct: null,
  maxPriceMovePct: null,
  search: '',
};

export const EarlyMomentumPage: React.FC = () => {
  const {
    provider,
    currency,
    btcPriceUsd,
    ethPriceUsd,
    capThresholds,
    navigate,
    systemStatus,
    earlyPresets,
    saveEarlyPreset,
    deleteEarlyPreset,
  } = useApp();

  const [tab, setTab] = useState<'bullish' | 'bearish'>('bullish');
  const [filters, setFilters] = useState<EarlyMomentumFilters>(DEFAULT_EARLY_FILTERS);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<EarlyMomentumResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showMethodology, setShowMethodology] = useState(false);
  const [showSectorsDropdown, setShowSectorsDropdown] = useState(false);
  const [presetName, setPresetName] = useState('');

  const loadEarlyMomentum = useCallback(async () => {
    if (!systemStatus) return;
    if (!systemStatus.feedConfigured) {
      setLoading(false);
      setError('Live market feed requires CMC_API_KEY to be configured in your server environment secrets.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const json = await fetchJson<EarlyMomentumResponse>('/api/early-momentum', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          tab,
          filters,
          capThresholds,
          page,
          pageSize: 30,
        }),
      });
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Early Momentum Finder');
    } finally {
      setLoading(false);
    }
  }, [provider, tab, filters, capThresholds, page, systemStatus]);

  useEffect(() => {
    void loadEarlyMomentum();
  }, [loadEarlyMomentum, systemStatus?.lastCollectionAt]);

  const updateFilter = <K extends keyof EarlyMomentumFilters>(key: K, val: EarlyMomentumFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: val }));
    setPage(1);
  };

  const toggleSector = (sector: string) => {
    setFilters((prev) => {
      const exists = prev.sectors.includes(sector);
      return {
        ...prev,
        sectors: exists ? prev.sectors.filter((s) => s !== sector) : [...prev.sectors, sector],
      };
    });
    setPage(1);
  };

  const resetFilters = () => {
    setFilters(DEFAULT_EARLY_FILTERS);
    setPage(1);
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    saveEarlyPreset(presetName, tab, filters);
    setPresetName('');
  };

  const effectiveDir =
    filters.directionFilter === 'tab' ? tab : filters.directionFilter === 'all' ? tab : filters.directionFilter;

  const formatScoreColor = (cls: string, score: number | null) => {
    if (score === null) return 'text-[#687386] dark:text-slate-400';
    if (cls.includes('Bullish')) return 'text-[#16A36A] dark:text-emerald-400';
    if (cls.includes('Bearish')) return 'text-[#E34D59] dark:text-rose-400';
    if (cls === 'Momentum Weakening') return 'text-amber-600 dark:text-amber-400';
    return 'text-[#14213D] dark:text-slate-200';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Compass className="h-5 w-5 text-[#3861FB]" />
            <h1 className="text-2xl font-bold tracking-tight text-[#14213D] dark:text-white">
              EARLY MOMENTUM FINDER
            </h1>
          </div>
          <p className="mt-0.5 text-sm text-[#687386] dark:text-slate-400">
            Discover emerging crypto momentum before major price movements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Top Tabs */}
          <div className="inline-flex rounded-lg border border-[#E5EAF2] bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              onClick={() => {
                setTab('bullish');
                setPage(1);
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'bullish'
                  ? 'bg-[#EAF1FF] text-[#16A36A] dark:bg-emerald-950/60 dark:text-emerald-400'
                  : 'text-[#687386] hover:text-[#14213D] dark:text-slate-400'
              }`}
            >
              Early Bullish
            </button>
            <button
              onClick={() => {
                setTab('bearish');
                setPage(1);
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'bearish'
                  ? 'bg-rose-50 text-[#E34D59] dark:bg-rose-950/50 dark:text-rose-400'
                  : 'text-[#687386] hover:text-[#14213D] dark:text-slate-400'
              }`}
            >
              Early Bearish
            </button>
          </div>

          <button
            onClick={() => setShowMethodology((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-3 text-xs font-semibold text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#3861FB]" />
            Scoring Model
          </button>

          <button
            onClick={() => void loadEarlyMomentum()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#3861FB] px-3.5 text-xs font-semibold text-white hover:bg-[#2950E8] whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Scan Now
          </button>
        </div>
      </div>

      {/* Methodology Drawer */}
      {showMethodology && (
        <div className="rounded-xl border border-[#3861FB]/25 bg-[#EAF1FF]/50 p-4 text-xs text-[#14213D] dark:border-blue-500/30 dark:bg-blue-950/25 dark:text-slate-200">
          <div className="font-bold text-sm mb-1.5">
            Early Momentum Score (0–100) — Multi-Factor Weighting &amp; Safeguards
          </div>
          <div className="grid gap-3 md:grid-cols-3 text-[#687386] dark:text-slate-300">
            <div>
              <strong className="text-[#14213D] dark:text-white">Weighted Composite:</strong> Acceleration (25 pts), Volume Expansion vs comparable baseline (25 pts), Early-stage Short-term Momentum (20 pts), Relative Sector Performance (10 pts), Multi-Window Consistency (10 pts), and Liquidity Quality (10 pts).
            </div>
            <div>
              <strong className="text-[#14213D] dark:text-white">Early-Stage Priority:</strong> Rewards developing acceleration + expanding volume in early moves while dampening over-extended 24h spikes. Low-liquidity tokens are capped at 48/100 so thin order books cannot dominate rankings.
            </div>
            <div>
              <strong className="text-[#14213D] dark:text-white">Data Integrity:</strong> Never fabricates missing snapshots, OHLCV breakouts, or volume history. Reports <em>Insufficient Data</em> when critical inputs are missing and flags quotes older than 10 minutes. Informational research only — not trade advice.
            </div>
          </div>
        </div>
      )}

      {/* Classification Summary Strip */}
      {data?.summary && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[#E5EAF2] bg-white px-4 py-3 text-xs dark:border-slate-800 dark:bg-[#111A2E]">
          <button
            onClick={() => {
              setTab('bullish');
              updateFilter('classificationFilter', 'strong_bullish');
            }}
            className="hover:underline text-left"
          >
            <span className="text-[#687386] dark:text-slate-400">Strong Developing Bullish:</span>{' '}
            <strong className="font-mono-num text-[#16A36A]">{data.summary.strongDevelopingBullish}</strong>
          </button>
          <button
            onClick={() => {
              setTab('bullish');
              updateFilter('classificationFilter', 'emerging_bullish');
            }}
            className="hover:underline text-left"
          >
            <span className="text-[#687386] dark:text-slate-400">Emerging Bullish:</span>{' '}
            <strong className="font-mono-num text-[#16A36A]">{data.summary.emergingBullish}</strong>
          </button>
          <button
            onClick={() => {
              setTab('bearish');
              updateFilter('classificationFilter', 'strong_bearish');
            }}
            className="hover:underline text-left"
          >
            <span className="text-[#687386] dark:text-slate-400">Strong Developing Bearish:</span>{' '}
            <strong className="font-mono-num text-[#E34D59]">{data.summary.strongDevelopingBearish}</strong>
          </button>
          <button
            onClick={() => {
              setTab('bearish');
              updateFilter('classificationFilter', 'emerging_bearish');
            }}
            className="hover:underline text-left"
          >
            <span className="text-[#687386] dark:text-slate-400">Emerging Bearish:</span>{' '}
            <strong className="font-mono-num text-[#E34D59]">{data.summary.emergingBearish}</strong>
          </button>
          <button
            onClick={() => {
              updateFilter('directionFilter', 'all');
              updateFilter('classificationFilter', 'weakening');
            }}
            className="hover:underline text-left"
          >
            <span className="text-[#687386] dark:text-slate-400">Momentum Weakening:</span>{' '}
            <strong className="font-mono-num text-amber-600 dark:text-amber-400">{data.summary.weakening}</strong>
          </button>
          {filters.classificationFilter !== 'all' && (
            <button
              onClick={() => {
                updateFilter('classificationFilter', 'all');
                updateFilter('directionFilter', 'tab');
              }}
              className="font-semibold text-[#3861FB] hover:underline"
            >
              Clear filter
            </button>
          )}
        </div>
      )}

      {/* Comprehensive 13-Filter Panel + Presets */}
      <section className="rounded-xl border border-[#E5EAF2] bg-white p-4 space-y-4 dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#14213D] dark:text-white">
            <Filter className="h-3.5 w-3.5 text-[#3861FB]" />
            <span>Early Momentum Scanner Filters</span>
            <span className="font-normal text-[#687386] dark:text-slate-400">
              · Ranked by Early Momentum Score ({filters.timeframe} window)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#687386]" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => updateFilter('search', e.target.value)}
                placeholder="Filter coin or symbol..."
                className="h-8 w-44 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] pl-8 pr-2.5 text-xs text-[#14213D] focus:border-[#3861FB] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <button
              onClick={resetFilters}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E5EAF2] bg-white px-2.5 text-xs font-medium text-[#687386] hover:text-[#14213D] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>
        </div>

        {/* Grid of 13 Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
          {/* 1. Market Ranking */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386]">Market Ranking</label>
            <select
              value={filters.rankMode}
              onChange={(e) => updateFilter('rankMode', e.target.value as EarlyMomentumFilters['rankMode'])}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="top100">Top 100</option>
              <option value="top200">Top 200</option>
              <option value="top300">Top 300</option>
              <option value="top400">Top 400</option>
              <option value="top500">Top 500</option>
              <option value="top750">Top 750</option>
              <option value="top1000">Top 1000</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {/* 2. Timeframe */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386]">Timeframe</label>
            <select
              value={filters.timeframe}
              onChange={(e) => updateFilter('timeframe', e.target.value as EarlyMomentumFilters['timeframe'])}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="5m">5 minutes (5m)</option>
              <option value="10m">10 minutes (10m)</option>
              <option value="15m">15 minutes (15m)</option>
              <option value="30m">30 minutes (30m)</option>
              <option value="1h">1 hour (1h)</option>
            </select>
          </div>

          {/* 3. Sectors Multi-Select */}
          <div className="relative">
            <label className="mb-1 block text-[11px] font-semibold text-[#687386]">Sectors</label>
            <button
              type="button"
              onClick={() => setShowSectorsDropdown((v) => !v)}
              className="flex h-8 w-full items-center justify-between rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs text-[#14213D] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <span className="truncate">
                {filters.sectors.length === 0 ? 'All Sectors' : `${filters.sectors.length} selected`}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[#687386] shrink-0" />
            </button>
            {showSectorsDropdown && (
              <div className="absolute left-0 top-14 z-30 w-60 max-h-60 overflow-y-auto rounded-xl border border-[#E5EAF2] bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-[#0F172A]">
                <div className="mb-1.5 flex items-center justify-between px-1 text-[11px]">
                  <span className="font-semibold text-[#14213D] dark:text-white">Select Sectors</span>
                  <button
                    type="button"
                    onClick={() => updateFilter('sectors', [])}
                    className="text-[#3861FB] hover:underline"
                  >
                    Clear
                  </button>
                </div>
                {ALL_SECTORS.map((sec) => (
                  <label
                    key={sec}
                    className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-[#F5F8FC] dark:hover:bg-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={filters.sectors.includes(sec)}
                      onChange={() => toggleSector(sec)}
                      className="rounded border-[#E5EAF2] text-[#3861FB]"
                    />
                    <span className="truncate">{sec}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* 4. Market Capitalization */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386]">Market Cap</label>
            <select
              value={filters.marketCapTier}
              onChange={(e) => updateFilter('marketCapTier', e.target.value as EarlyMomentumFilters['marketCapTier'])}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="all">All Caps</option>
              <option value="large">Large Cap (≥ $10B)</option>
              <option value="mid">Mid Cap ($500M–$10B)</option>
              <option value="small">Small Cap ($50M–$500M)</option>
              <option value="micro">Micro Cap (&lt; $50M)</option>
              <option value="custom">Custom Min / Max</option>
            </select>
          </div>

          {/* 5. Minimum Trading Volume */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386]">Min 24h Volume</label>
            <select
              value={filters.minVolume24h ?? ''}
              onChange={(e) => updateFilter('minVolume24h', e.target.value ? Number(e.target.value) : null)}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">Any Volume</option>
              <option value="500000">$500K+</option>
              <option value="1000000">$1M+</option>
              <option value="5000000">$5M+</option>
              <option value="10000000">$10M+</option>
              <option value="50000000">$50M+</option>
              <option value="100000000">$100M+</option>
            </select>
          </div>

          {/* 6. Minimum Volume Ratio */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386]">Min Volume Ratio</label>
            <select
              value={filters.minVolumeRatio ?? ''}
              onChange={(e) => updateFilter('minVolumeRatio', e.target.value ? Number(e.target.value) : null)}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">Any Ratio</option>
              <option value="1.25">≥ 1.25x</option>
              <option value="1.5">≥ 1.5x (Elevated)</option>
              <option value="2">≥ 2.0x (High)</option>
              <option value="3">≥ 3.0x (Unusual)</option>
              <option value="5">≥ 5.0x (Extreme)</option>
            </select>
          </div>

          {/* 7. Minimum Early Momentum Score */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386]">Min Early Score</label>
            <select
              value={filters.minEarlyScore ?? ''}
              onChange={(e) => updateFilter('minEarlyScore', e.target.value ? Number(e.target.value) : null)}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">Any Score (0–100)</option>
              <option value="40">≥ 40</option>
              <option value="50">≥ 50 (Emerging)</option>
              <option value="60">≥ 60</option>
              <option value="72">≥ 72 (Strong)</option>
              <option value="80">≥ 80</option>
            </select>
          </div>

          {/* 8. Liquidity Threshold */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386]">Liquidity Threshold</label>
            <select
              value={filters.liquidityTier}
              onChange={(e) => updateFilter('liquidityTier', e.target.value as EarlyMomentumFilters['liquidityTier'])}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="all">Include All Liquidity</option>
              <option value="adequate">Adequate+ (Excl. Low)</option>
              <option value="high">High Liquidity Only</option>
            </select>
          </div>

          {/* 8b. Min Vol/MCap Ratio */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386]">Min Vol / Cap</label>
            <select
              value={filters.minVolMcapRatio ?? ''}
              onChange={(e) => updateFilter('minVolMcapRatio', e.target.value ? Number(e.target.value) : null)}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">Any Vol/Cap</option>
              <option value="0.005">≥ 0.5%</option>
              <option value="0.01">≥ 1.0%</option>
              <option value="0.02">≥ 2.0%</option>
              <option value="0.05">≥ 5.0%</option>
            </select>
          </div>

          {/* 9. Bullish / Bearish Direction Filter */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386]">Direction Filter</label>
            <select
              value={filters.directionFilter}
              onChange={(e) => updateFilter('directionFilter', e.target.value as EarlyMomentumFilters['directionFilter'])}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="tab">Match Active Tab ({tab === 'bullish' ? 'Bullish' : 'Bearish'})</option>
              <option value="all">All Directions</option>
              <option value="bullish">Bullish Only</option>
              <option value="bearish">Bearish Only</option>
            </select>
          </div>

          {/* 10. Min & Max Price Movement % */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386]">
              Min {filters.timeframe} Move %
            </label>
            <input
              type="number"
              step="0.1"
              value={filters.minPriceMovePct ?? ''}
              onChange={(e) =>
                updateFilter('minPriceMovePct', e.target.value === '' ? null : Number(e.target.value))
              }
              placeholder="e.g. 0.2"
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386]">
              Max {filters.timeframe} Move %
            </label>
            <input
              type="number"
              step="0.1"
              value={filters.maxPriceMovePct ?? ''}
              onChange={(e) =>
                updateFilter('maxPriceMovePct', e.target.value === '' ? null : Number(e.target.value))
              }
              placeholder="e.g. 4.0"
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Custom Rank / Cap Inputs + Checkboxes + Presets */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF2] pt-3 text-xs dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-4">
            {/* Classification Select */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-[#687386]">Classification:</span>
              <select
                value={filters.classificationFilter}
                onChange={(e) =>
                  updateFilter('classificationFilter', e.target.value as EarlyMomentumFilters['classificationFilter'])
                }
                className="h-7 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="all">All Classifications</option>
                <option value="strong_bullish">Strong Developing Bullish</option>
                <option value="emerging_bullish">Emerging Bullish</option>
                <option value="strong_bearish">Strong Developing Bearish</option>
                <option value="emerging_bearish">Emerging Bearish</option>
                <option value="weakening">Momentum Weakening</option>
              </select>
            </div>

            {filters.rankMode === 'custom' && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#687386]">Rank:</span>
                <input
                  type="number"
                  min={1}
                  value={filters.rankMin}
                  onChange={(e) => updateFilter('rankMin', Number(e.target.value) || 1)}
                  className="h-7 w-16 rounded border border-[#E5EAF2] bg-[#F5F8FC] px-2 font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
                <span>–</span>
                <input
                  type="number"
                  min={1}
                  value={filters.rankMax}
                  onChange={(e) => updateFilter('rankMax', Number(e.target.value) || 1000)}
                  className="h-7 w-16 rounded border border-[#E5EAF2] bg-[#F5F8FC] px-2 font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            )}

            {filters.marketCapTier === 'custom' && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#687386]">Cap ($):</span>
                <input
                  type="number"
                  placeholder="Min"
                  value={filters.marketCapMin ?? ''}
                  onChange={(e) =>
                    updateFilter('marketCapMin', e.target.value ? Number(e.target.value) : null)
                  }
                  className="h-7 w-24 rounded border border-[#E5EAF2] bg-[#F5F8FC] px-2 font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
                <span>–</span>
                <input
                  type="number"
                  placeholder="Max"
                  value={filters.marketCapMax ?? ''}
                  onChange={(e) =>
                    updateFilter('marketCapMax', e.target.value ? Number(e.target.value) : null)
                  }
                  className="h-7 w-24 rounded border border-[#E5EAF2] bg-[#F5F8FC] px-2 font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            )}

            <label className="flex cursor-pointer items-center gap-1.5 text-[#14213D] dark:text-slate-200">
              <input
                type="checkbox"
                checked={filters.excludeStablecoins}
                onChange={(e) => updateFilter('excludeStablecoins', e.target.checked)}
                className="rounded border-[#E5EAF2] text-[#3861FB]"
              />
              <span>Exclude Stablecoins</span>
            </label>

            <label className="flex cursor-pointer items-center gap-1.5 text-[#14213D] dark:text-slate-200">
              <input
                type="checkbox"
                checked={filters.excludeWrapped}
                onChange={(e) => updateFilter('excludeWrapped', e.target.checked)}
                className="rounded border-[#E5EAF2] text-[#3861FB]"
              />
              <span>Exclude Wrapped Assets</span>
            </label>
          </div>

          {/* Save & Load Filter Presets */}
          <form onSubmit={handleSavePreset} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Preset name..."
              className="h-7 w-32 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#3861FB]/30 bg-[#EAF1FF] px-2.5 text-xs font-semibold text-[#3861FB] hover:bg-[#3861FB] hover:text-white dark:bg-blue-950/40 dark:text-blue-300"
            >
              <Bookmark className="h-3 w-3" />
              Save Preset
            </button>
          </form>
        </div>

        {/* Saved Presets Strip */}
        {earlyPresets.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#E5EAF2] pt-2.5 text-xs dark:border-slate-800">
            <span className="text-[11px] font-semibold text-[#687386]">Saved Presets:</span>
            {earlyPresets.map((p) => (
              <div
                key={p.id}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => {
                    setTab(p.tab);
                    setFilters(p.filters);
                    setPage(1);
                  }}
                  className="font-semibold text-[#14213D] hover:text-[#3861FB] dark:text-slate-200"
                >
                  {p.name}
                </button>
                <span className="text-[10px] text-[#687386]">({p.tab})</span>
                <button
                  type="button"
                  onClick={() => deleteEarlyPreset(p.id)}
                  title="Delete preset"
                  className="ml-0.5 text-[#687386] hover:text-[#E34D59]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Error Banner */}
      {error && (
        <div className="rounded-xl border border-[#E34D59]/30 bg-white p-4 text-xs text-[#E34D59] dark:bg-[#111A2E]">
          {error}
        </div>
      )}

      {/* 12-Column Results Table */}
      <section className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5EAF2] bg-[#F5F8FC] text-[#687386] dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Rank</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Coin</th>
                <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Price</th>
                <th className="px-2.5 py-2.5 text-right font-semibold whitespace-nowrap">5m %</th>
                <th className="px-2.5 py-2.5 text-right font-semibold whitespace-nowrap">15m %</th>
                <th className="px-2.5 py-2.5 text-right font-semibold whitespace-nowrap">1h %</th>
                <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Accel (pp)</th>
                <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Vol Ratio</th>
                <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Rel Sector</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Early Momentum Score</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Liquidity Status</th>
                <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Detected</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
              {loading && !data ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={12} className="px-4 py-3">
                      <div className="h-4 animate-pulse rounded bg-[#F5F8FC] dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-12 text-center text-xs text-[#687386] dark:text-slate-400">
                    No cryptocurrencies matched the active Early Momentum Finder filters. Try adjusting score, liquidity, or price movement thresholds.
                  </td>
                </tr>
              ) : (
                data.items.map((coin) => {
                  const em = coin.earlyMomentum;
                  const activeScore =
                    !em || em.status !== 'valid'
                      ? null
                      : effectiveDir === 'bearish'
                      ? em.earlyBearishScore
                      : em.earlyBullishScore;

                  const accVal = em?.accelerationPp;
                  const volRatio = em?.volumeRatio;
                  const relSec = em?.relativeSectorPct;

                  return (
                    <tr
                      key={coin.id}
                      onClick={() => navigate('coin', { coinId: coin.id })}
                      className="cursor-pointer hover:bg-[#F5F8FC]/90 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-3 py-2.5 font-mono-num text-[#687386] dark:text-slate-400 whitespace-nowrap">
                        #{coin.rank}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <CoinLogo logo={coin.logo} symbol={coin.symbol} name={coin.name} size={24} />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#14213D] dark:text-white truncate max-w-[135px]">
                              {coin.name}
                            </div>
                            <div className="text-[11px] text-[#687386] dark:text-slate-400">
                              {coin.symbol} · {coin.sector}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#14213D] dark:text-white whitespace-nowrap">
                        {formatPrice(coin.price, currency, btcPriceUsd, ethPriceUsd)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 text-right font-mono-num whitespace-nowrap ${
                          em?.change5m === null || em?.change5m === undefined
                            ? 'text-[#687386]'
                            : em.change5m >= 0
                            ? 'text-[#16A36A]'
                            : 'text-[#E34D59]'
                        }`}
                      >
                        {formatPercent(em?.change5m)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 text-right font-mono-num whitespace-nowrap ${
                          em?.change15m === null || em?.change15m === undefined
                            ? 'text-[#687386]'
                            : em.change15m >= 0
                            ? 'text-[#16A36A]'
                            : 'text-[#E34D59]'
                        }`}
                      >
                        {formatPercent(em?.change15m)}
                      </td>
                      <td
                        className={`px-2.5 py-2.5 text-right font-mono-num whitespace-nowrap ${
                          em?.change1h === null || em?.change1h === undefined
                            ? 'text-[#687386]'
                            : em.change1h >= 0
                            ? 'text-[#16A36A]'
                            : 'text-[#E34D59]'
                        }`}
                      >
                        {formatPercent(em?.change1h)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono-num font-semibold whitespace-nowrap ${
                          accVal === null || accVal === undefined
                            ? 'text-[#687386]'
                            : accVal > 0
                            ? 'text-[#16A36A]'
                            : accVal < 0
                            ? 'text-[#E34D59]'
                            : 'text-[#687386]'
                        }`}
                      >
                        {accVal === null || accVal === undefined
                          ? 'Insufficient Data'
                          : `${accVal > 0 ? '+' : ''}${accVal.toFixed(2)} pp`}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono-num font-semibold whitespace-nowrap ${
                          volRatio === null || volRatio === undefined
                            ? 'text-[#687386]'
                            : volRatio >= 2
                            ? 'text-[#3861FB] dark:text-blue-400'
                            : 'text-[#14213D] dark:text-slate-200'
                        }`}
                      >
                        {volRatio === null || volRatio === undefined ? '—' : `${volRatio.toFixed(2)}x`}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono-num font-medium whitespace-nowrap ${
                          relSec === null || relSec === undefined
                            ? 'text-[#687386]'
                            : relSec >= 0
                            ? 'text-[#16A36A]'
                            : 'text-[#E34D59]'
                        }`}
                      >
                        {formatPercent(relSec)}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {activeScore === null ? (
                          <span className="text-[#687386] dark:text-slate-400 font-medium">
                            Insufficient Data
                          </span>
                        ) : (
                          <div>
                            <div className={`font-mono-num font-bold ${formatScoreColor(em!.classification, activeScore)}`}>
                              {activeScore}/100
                            </div>
                            <div className="text-[11px] text-[#687386] dark:text-slate-400">
                              {em!.classification}
                            </div>
                          </div>
                        )}
                      </td>
                      <td
                        className={`px-3 py-2.5 font-medium whitespace-nowrap ${
                          em?.liquidityStatus === 'High Liquidity'
                            ? 'text-[#16A36A] dark:text-emerald-400'
                            : em?.liquidityStatus === 'Adequate Liquidity'
                            ? 'text-[#14213D] dark:text-slate-200'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {em?.liquidityStatus || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400 whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          {em?.isStaleData && (
                            <span title={em.staleNote || 'Stale quote (>10m)'}>
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                            </span>
                          )}
                          <span>{formatRelativeTime(em?.detectedAtUtc || coin.lastUpdated)}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {data && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF2] px-5 py-3 text-xs text-[#687386] dark:border-slate-800 dark:text-slate-400">
            <span>
              Matched <strong className="font-mono-num text-[#14213D] dark:text-white">{data.totalCount}</strong>{' '}
              early {tab} candidates · {filters.timeframe} window · {data.dataSource || 'CoinPulse Market Engine'} ·{' '}
              <strong className="text-[#14213D] dark:text-slate-200">{data.dataQualityStatus || 'Live'}</strong> ·{' '}
              <span className="font-mono-num">{data.detectedAtUtc.slice(11, 19)}Z</span>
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
    </div>
  );
};
