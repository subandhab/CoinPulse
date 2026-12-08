import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Compass, HelpCircle, Star } from 'lucide-react';
import { CoinLogo } from '../components/CoinLogo.tsx';
import { MomentumIndicator } from '../components/MomentumBadge.tsx';
import { ScannerFilterPanel } from '../components/ScannerFilterPanel.tsx';
import { DEFAULT_SCANNER_FILTERS, useApp } from '../context/AppContext.tsx';
import type { CoinMarketItem, ScannerFilters } from '../types/market.ts';
import { TIMEFRAME_OPTIONS } from '../types/market.ts';
import {
  formatCompactCurrency,
  formatCompactNumber,
  formatPercent,
  formatPrice,
  formatSignedPriceDelta,
} from '../utils/format.ts';
import { fetchJson } from '../utils/api.ts';

interface MomentumScannerPageProps {
  mode: 'gainers' | 'losers';
}

export const MomentumScannerPage: React.FC<MomentumScannerPageProps> = ({ mode }) => {
  const {
    provider,
    currency,
    btcPriceUsd,
    ethPriceUsd,
    navigate,
    isCoinWatchlisted,
    toggleCoinWatchlist,
    capThresholds,
    systemStatus,
  } = useApp();

  const [filters, setFilters] = useState<ScannerFilters>(() => ({
    ...DEFAULT_SCANNER_FILTERS,
    sortBy: mode === 'losers' ? 'change_asc' : 'change_desc',
  }));

  // Reset default sort when switching between Gainers & Losers pages
  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      sortBy: mode === 'losers' ? 'change_asc' : 'change_desc',
    }));
    setPage(1);
  }, [mode]);

  const [items, setItems] = useState<CoinMarketItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFormula, setShowFormula] = useState(false);
  const [scannerMeta, setScannerMeta] = useState<{
    dataSource: string;
    dataQualityStatus: string;
    lastUpdated: string;
  } | null>(null);

  const fetchScanner = useCallback(async () => {
    if (!systemStatus) return;
    if (!systemStatus.feedConfigured) {
      setLoading(false);
      setError('Live market feed requires CMC_API_KEY to be configured in your server environment secrets.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const json = await fetchJson<{
        items?: CoinMarketItem[];
        totalCount?: number;
        totalPages?: number;
        dataSource?: string;
        dataQualityStatus?: string;
        lastUpdated?: string;
      }>('/api/scanner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          mode,
          filters,
          capThresholds,
          page,
          pageSize,
        }),
      });
      setItems(json.items || []);
      setTotalCount(json.totalCount || 0);
      setTotalPages(json.totalPages || 1);
      setScannerMeta({
        dataSource: json.dataSource || 'CoinPulse Market Engine',
        dataQualityStatus: json.dataQualityStatus || 'Live',
        lastUpdated: json.lastUpdated || new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load scanner results');
    } finally {
      setLoading(false);
    }
  }, [provider, mode, filters, capThresholds, page, pageSize, systemStatus]);

  useEffect(() => {
    void fetchScanner();
  }, [fetchScanner, systemStatus?.lastCollectionAt]);

  const activeTimeframeLabel =
    TIMEFRAME_OPTIONS.find((t) => t.key === filters.timeframe)?.label || filters.timeframe;

  const isLosers = mode === 'losers';

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#14213D] dark:text-white">
            {isLosers
              ? 'LOSERS — Find Your Next Short Opportunity'
              : 'GAINERS — Find Your Next Long Opportunity'}
          </h1>
          <p className="mt-0.5 text-sm text-[#687386] dark:text-slate-400">
            {isLosers
              ? `Scanning downward price momentum over ${activeTimeframeLabel} using live market quotes and UTC price snapshots`
              : `Scanning upward price momentum over ${activeTimeframeLabel} using live market quotes and UTC price snapshots`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => navigate('early-momentum')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#3861FB] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400 whitespace-nowrap"
          >
            <Compass className="h-3.5 w-3.5" />
            Early Momentum Finder
          </button>
          <button
            onClick={() => setShowFormula((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-3 py-1.5 text-xs font-medium text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#3861FB]" />
            Momentum Score Formula
          </button>
        </div>
      </div>

      {/* Transparent Formula Documentation Panel */}
      {showFormula && (
        <div className="rounded-xl border border-[#3861FB]/25 bg-[#EAF1FF]/50 p-4 text-xs text-[#14213D] dark:border-blue-500/30 dark:bg-blue-950/30 dark:text-slate-200 space-y-2">
          <div>
            <div className="font-semibold text-sm mb-1">
              CoinPulse Momentum Score (0–100) — Transparent Methodology
            </div>
            <p className="text-[#687386] dark:text-slate-300 leading-relaxed">
              Each cryptocurrency receives separate Bullish and Bearish Momentum Scores computed from five normalized inputs:
              <strong> Price Momentum Magnitude (35%)</strong> scaled to the selected timeframe window,
              <strong> Momentum Acceleration (20%)</strong> comparing current hourly velocity against the 24h baseline,
              <strong> Volume Expansion (20%)</strong> via Volume/Market Cap turnover and 24h volume change,
              <strong> Liquidity Depth (15%)</strong> via logarithmic 24h USD volume, and
              <strong> Multi-Timeframe Consistency (10%)</strong> across 5m, 1h, 24h, and 7d alignment.
            </p>
          </div>
          <div className="border-t border-[#3861FB]/20 pt-2">
            <div className="font-semibold text-sm mb-1">
              Momentum Acceleration &amp; Unusual Volume Detectors
            </div>
            <p className="text-[#687386] dark:text-slate-300 leading-relaxed">
              <code className="font-mono text-[11px]">
                Acceleration (pp) = Current Window Return (%) − Previous Window Return (%)
              </code>{' '}
              across consecutive equal-length UTC windows, while{' '}
              <code className="font-mono text-[11px]">
                Volume Ratio = Current Window Volume / Average Comparable Window Volume
              </code>{' '}
              and{' '}
              <code className="font-mono text-[11px]">
                Volume Increase (%) = ((Current − Average) / Average) × 100
              </code>
              . Missing snapshots report <em>Insufficient history</em> or <em>Insufficient volume history</em>. Research observations only.
            </p>
          </div>
        </div>
      )}

      {/* 8-Filter Panel */}
      <ScannerFilterPanel
        mode={mode}
        appliedFilters={filters}
        onApply={(next) => {
          setFilters(next);
          setPage(1);
        }}
      />

      {/* Momentum Acceleration Quick-Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF2] bg-white px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-semibold text-[#14213D] dark:text-white">
            Momentum Acceleration ({filters.accelWindow || '15m'}):
          </span>
          <button
            onClick={() => {
              setFilters((p) => ({
                ...p,
                accelCategory: 'all',
                sortBy: isLosers ? 'accel_asc' : 'accel_desc',
              }));
              setPage(1);
            }}
            className={`font-medium hover:underline ${
              (isLosers && filters.sortBy === 'accel_asc') || (!isLosers && filters.sortBy === 'accel_desc')
                ? 'text-[#3861FB] font-semibold'
                : 'text-[#687386] dark:text-slate-400'
            }`}
          >
            Sort by Fastest {isLosers ? 'Bearish' : 'Bullish'} Acceleration
          </button>
          <span className="text-[#E5EAF2] dark:text-slate-700">|</span>
          <button
            onClick={() => {
              const target = isLosers ? 'strong_bearish' : 'strong_bullish';
              setFilters((p) => ({
                ...p,
                accelCategory: p.accelCategory === target ? 'all' : target,
              }));
              setPage(1);
            }}
            className={`font-medium hover:underline ${
              filters.accelCategory === (isLosers ? 'strong_bearish' : 'strong_bullish')
                ? isLosers
                  ? 'text-[#E34D59] font-semibold'
                  : 'text-[#16A36A] font-semibold'
                : 'text-[#687386] dark:text-slate-400'
            }`}
          >
            {isLosers ? 'Strong Bearish Acceleration' : 'Strong Bullish Acceleration'}
          </button>
          <button
            onClick={() => {
              const target = isLosers ? 'early_bearish' : 'early_bullish';
              setFilters((p) => ({
                ...p,
                accelCategory: p.accelCategory === target ? 'all' : target,
              }));
              setPage(1);
            }}
            className={`font-medium hover:underline ${
              filters.accelCategory === (isLosers ? 'early_bearish' : 'early_bullish')
                ? isLosers
                  ? 'text-[#E34D59] font-semibold'
                  : 'text-[#16A36A] font-semibold'
                : 'text-[#687386] dark:text-slate-400'
            }`}
          >
            {isLosers ? 'Early Bearish Acceleration' : 'Early Bullish Acceleration'}
          </button>
        </div>
        {((filters.accelCategory && filters.accelCategory !== 'all') ||
          (filters.volumePatternFilter && filters.volumePatternFilter !== 'all')) && (
          <button
            onClick={() => {
              setFilters((p) => ({ ...p, accelCategory: 'all', volumePatternFilter: 'all' }));
              setPage(1);
            }}
            className="text-xs font-semibold text-[#3861FB] hover:underline"
          >
            Clear quick filters
          </button>
        )}
      </div>

      {/* Unusual Volume Quick-Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF2] bg-white px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-semibold text-[#14213D] dark:text-white">
            Unusual Volume ({filters.volumeWindow || '1h'}):
          </span>
          <button
            onClick={() => {
              setFilters((p) => ({ ...p, sortBy: 'vol_ratio_desc' }));
              setPage(1);
            }}
            className={`font-medium hover:underline ${
              filters.sortBy === 'vol_ratio_desc'
                ? 'text-[#3861FB] font-semibold'
                : 'text-[#687386] dark:text-slate-400'
            }`}
          >
            Sort by Highest Volume Ratio
          </button>
          <span className="text-[#E5EAF2] dark:text-slate-700">|</span>
          <button
            onClick={() => {
              const target = isLosers ? 'bearish_expansion' : 'bullish_expansion';
              setFilters((p) => ({
                ...p,
                volumePatternFilter: p.volumePatternFilter === target ? 'all' : target,
              }));
              setPage(1);
            }}
            className={`font-medium hover:underline ${
              filters.volumePatternFilter === (isLosers ? 'bearish_expansion' : 'bullish_expansion')
                ? isLosers
                  ? 'text-[#E34D59] font-semibold'
                  : 'text-[#16A36A] font-semibold'
                : 'text-[#687386] dark:text-slate-400'
            }`}
          >
            {isLosers ? 'Bearish Volume Expansion' : 'Bullish Volume Expansion'}
          </button>
          <button
            onClick={() => {
              setFilters((p) => ({
                ...p,
                volumePatternFilter:
                  p.volumePatternFilter === 'positive_divergence' ? 'all' : 'positive_divergence',
              }));
              setPage(1);
            }}
            className={`font-medium hover:underline ${
              filters.volumePatternFilter === 'positive_divergence'
                ? 'text-[#3861FB] font-semibold'
                : 'text-[#687386] dark:text-slate-400'
            }`}
          >
            Positive Volume Divergence
          </button>
          <button
            onClick={() => {
              setFilters((p) => ({
                ...p,
                volumePatternFilter:
                  p.volumePatternFilter === 'extreme_volume' ? 'all' : 'extreme_volume',
              }));
              setPage(1);
            }}
            className={`font-medium hover:underline ${
              filters.volumePatternFilter === 'extreme_volume'
                ? 'text-[#3861FB] font-semibold'
                : 'text-[#687386] dark:text-slate-400'
            }`}
          >
            Extreme Volume (≥5x)
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#E34D59]/30 bg-white p-4 text-xs text-[#E34D59] dark:bg-[#111A2E]">
          {error}
        </div>
      )}

      {/* 16-Column Momentum & Volume Table */}
      <div className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="overflow-x-auto max-h-[70vh]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-20 bg-[#F5F8FC] border-b border-[#E5EAF2] text-[#687386] dark:bg-slate-900 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">#</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">Coin</th>
                <th className="px-2 py-3 font-semibold whitespace-nowrap">Symbol</th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">Current Price</th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                  Change ({filters.timeframe})
                </th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">Abs. Change</th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                  Accel ({filters.accelWindow || '15m'})
                </th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">Market Cap</th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">24H Volume</th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                  Vol Ratio ({filters.volumeWindow || '1h'})
                </th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">Vol / Cap</th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">Circ. Supply</th>
                <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">Rank</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">Sector</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">Momentum Score</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">Early Score</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">CoinPulse Intelligence</th>
                <th className="px-3 py-3 text-center font-semibold whitespace-nowrap">Watch</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
              {loading && items.length === 0 ? (
                Array.from({ length: 10 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={18} className="px-4 py-3">
                      <div className="h-4 animate-pulse rounded bg-[#F5F8FC] dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={18} className="px-4 py-12 text-center text-sm text-[#687386]">
                    No {isLosers ? 'losers' : 'gainers'} matched the active filters for {activeTimeframeLabel}.
                  </td>
                </tr>
              ) : (
                items.map((c, idx) => {
                  const starred = isCoinWatchlisted(c.id);
                  const rowNum = (page - 1) * pageSize + idx + 1;
                  const missingSnapshot =
                    c.selectedTimeframeChangePct === null ||
                    c.selectedTimeframeStatus === 'collecting_data' ||
                    c.selectedTimeframeStatus === 'insufficient_history';

                  return (
                    <tr
                      key={c.id}
                      onClick={() => navigate('coin', { coinId: c.id })}
                      className="cursor-pointer hover:bg-[#F5F8FC]/85 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-3 py-2.5 font-mono-num text-[#687386] dark:text-slate-400">
                        {rowNum}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <CoinLogo logo={c.logo} symbol={c.symbol} name={c.name} size={24} />
                          <span className="font-semibold text-[#14213D] dark:text-white">
                            {c.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-2 py-2.5 font-mono-num font-semibold text-[#687386] dark:text-slate-400">
                        {c.symbol}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#14213D] dark:text-white whitespace-nowrap">
                        {formatPrice(c.price, currency, btcPriceUsd, ethPriceUsd)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num font-bold whitespace-nowrap">
                        {missingSnapshot ? (
                          <span className="text-[11px] font-normal text-[#687386] dark:text-slate-400">
                            {c.selectedTimeframeStatus === 'collecting_data'
                              ? 'Collecting data'
                              : 'Insufficient history'}
                          </span>
                        ) : (
                          <span
                            className={
                              (c.selectedTimeframeChangePct ?? 0) >= 0
                                ? 'text-[#16A36A]'
                                : 'text-[#E34D59]'
                            }
                          >
                            {formatPercent(c.selectedTimeframeChangePct)}
                          </span>
                        )}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono-num whitespace-nowrap ${
                          missingSnapshot
                            ? 'text-[#687386]'
                            : (c.selectedTimeframeAbsChange ?? 0) >= 0
                            ? 'text-[#16A36A]'
                            : 'text-[#E34D59]'
                        }`}
                      >
                        {missingSnapshot
                          ? '—'
                          : formatSignedPriceDelta(
                              c.selectedTimeframeAbsChange,
                              currency,
                              btcPriceUsd,
                              ethPriceUsd
                            )}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {!c.acceleration || c.acceleration.status !== 'valid' || c.acceleration.accelerationPp === null ? (
                          <span className="text-[11px] text-[#687386] dark:text-slate-400">
                            Insufficient history
                          </span>
                        ) : (
                          <div>
                            <div
                              className={`font-mono-num font-bold ${
                                c.acceleration.accelerationPp > 0
                                  ? 'text-[#16A36A]'
                                  : c.acceleration.accelerationPp < 0
                                  ? 'text-[#E34D59]'
                                  : 'text-[#687386] dark:text-slate-400'
                              }`}
                            >
                              {c.acceleration.accelerationPp > 0 ? '+' : ''}
                              {c.acceleration.accelerationPp.toFixed(2)} pp
                            </div>
                            <div className="text-[10px] font-mono-num text-[#687386] dark:text-slate-400">
                              {formatPercent(c.acceleration.previousReturnPct)} →{' '}
                              {formatPercent(c.acceleration.currentReturnPct)}
                            </div>
                            <div
                              className={`text-[10px] font-medium ${
                                c.acceleration.direction === 'Bullish'
                                  ? 'text-[#16A36A]'
                                  : c.acceleration.direction === 'Bearish'
                                  ? 'text-[#E34D59]'
                                  : 'text-[#687386] dark:text-slate-400'
                              }`}
                            >
                              {c.acceleration.category.replace(' Acceleration', '')}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#14213D] dark:text-slate-200 whitespace-nowrap">
                        {formatCompactCurrency(c.marketCap, currency, btcPriceUsd, ethPriceUsd)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400 whitespace-nowrap">
                        {formatCompactCurrency(c.volume24h, currency, btcPriceUsd, ethPriceUsd)}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {!c.unusualVolume ||
                        c.unusualVolume.status !== 'valid' ||
                        c.unusualVolume.volumeRatio === null ? (
                          <span className="text-[11px] text-[#687386] dark:text-slate-400">
                            Insufficient volume history
                          </span>
                        ) : (
                          <div>
                            <div
                              className={`font-mono-num font-bold ${
                                c.unusualVolume.patternClassification === 'Bearish Volume Expansion'
                                  ? 'text-[#E34D59]'
                                  : c.unusualVolume.volumeRatio >= 5
                                  ? 'text-[#3861FB]'
                                  : c.unusualVolume.volumeRatio >= 1.5
                                  ? 'text-[#16A36A]'
                                  : 'text-[#687386] dark:text-slate-400'
                              }`}
                            >
                              {c.unusualVolume.volumeRatio.toFixed(2)}x{' '}
                              <span className="text-[10px] font-medium">
                                ({formatPercent(c.unusualVolume.volumeIncreasePct)})
                              </span>
                            </div>
                            <div className="text-[10px] text-[#687386] dark:text-slate-400">
                              {c.unusualVolume.patternClassification}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400 whitespace-nowrap">
                        {(c.volumeMarketCapRatio * 100).toFixed(2)}%
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400 whitespace-nowrap">
                        {formatCompactNumber(c.circulatingSupply)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#687386] dark:text-slate-400">
                        #{c.rank}
                      </td>
                      <td className="px-3 py-2.5 text-[#687386] dark:text-slate-400 whitespace-nowrap">
                        {c.sector}
                      </td>
                      <td className="px-3 py-2.5">
                        <MomentumIndicator
                          mode={isLosers ? 'bearish' : 'bullish'}
                          bullishScore={c.bullishScore}
                          bearishScore={c.bearishScore}
                          status={c.momentumStatus}
                          compact
                        />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {!c.earlyMomentum || c.earlyMomentum.status !== 'valid' ? (
                          <span className="text-[11px] text-[#687386] dark:text-slate-400">
                            Insufficient Data
                          </span>
                        ) : (
                          <div>
                            <div
                              className={`font-mono-num font-bold ${
                                isLosers
                                  ? 'text-[#E34D59] dark:text-rose-400'
                                  : 'text-[#16A36A] dark:text-emerald-400'
                              }`}
                            >
                              {isLosers
                                ? c.earlyMomentum.earlyBearishScore ?? '—'
                                : c.earlyMomentum.earlyBullishScore ?? '—'}
                              /100
                            </div>
                            <div className="text-[10px] text-[#687386] dark:text-slate-400">
                              {c.earlyMomentum.classification
                                .replace(' Momentum', '')
                                .replace('Developing ', '')}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {c.intelligence ? (
                          <div>
                            <div
                              className={`text-[11px] font-semibold ${
                                c.intelligence.classification.includes('Bullish')
                                  ? 'text-[#16A36A] dark:text-emerald-400'
                                  : c.intelligence.classification.includes('Bearish')
                                  ? 'text-[#E34D59] dark:text-rose-400'
                                  : c.intelligence.classification === 'Momentum Weakening'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-[#687386] dark:text-slate-400'
                              }`}
                            >
                              {c.intelligence.classification}
                            </div>
                            <div className="text-[10px] text-[#687386] dark:text-slate-400">
                              {c.intelligence.liquidityStatus} · {c.intelligence.dataQualityStatus}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#687386]">—</span>
                        )}
                      </td>
                      <td
                        className="px-3 py-2.5 text-center"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCoinWatchlist(c.id);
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
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF2] px-4 py-3 text-xs text-[#687386] dark:border-slate-800 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Matching {isLosers ? 'Short Setups' : 'Long Setups'}:{' '}
              <strong className="font-mono-num text-[#14213D] dark:text-white">{totalCount}</strong>
              {scannerMeta && (
                <>
                  {' '}· TF {filters.timeframe} · {scannerMeta.dataSource} ·{' '}
                  <strong className="text-[#14213D] dark:text-slate-200">{scannerMeta.dataQualityStatus}</strong> ·{' '}
                  <span className="font-mono-num">{scannerMeta.lastUpdated.slice(11, 19)}Z</span>
                </>
              )}
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="h-7 rounded border border-[#E5EAF2] bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-7 items-center gap-1 rounded border border-[#E5EAF2] px-2.5 disabled:opacity-40 dark:border-slate-700"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="font-mono-num">
              Page {page} of {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-7 items-center gap-1 rounded border border-[#E5EAF2] px-2.5 disabled:opacity-40 dark:border-slate-700"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
