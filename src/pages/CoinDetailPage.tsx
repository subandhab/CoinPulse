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
import { AlertTriangle, ArrowLeft, Bell, Check, Compass, Copy, Star } from 'lucide-react';
import { CoinLogo } from '../components/CoinLogo.tsx';
import { CoinPulseIntelligenceCard } from '../components/CoinPulseIntelligenceCard.tsx';
import { MomentumIndicator } from '../components/MomentumBadge.tsx';
import { useApp } from '../context/AppContext.tsx';
import type { CoinCandlePoint, CoinDetailResponse, VolumeWindow } from '../types/market.ts';
import { TIMEFRAME_OPTIONS, VOLUME_WINDOWS } from '../types/market.ts';
import {
  formatCompactCurrency,
  formatCompactNumber,
  formatPercent,
  formatPrice,
  formatRelativeTime,
} from '../utils/format.ts';
import { fetchJson } from '../utils/api.ts';

const CHART_RANGES = ['5m', '15m', '1h', '4h', '24h', '7d', '30d', '90d'] as const;

export const CoinDetailPage: React.FC = () => {
  const {
    selectedCoinId,
    provider,
    currency,
    btcPriceUsd,
    ethPriceUsd,
    navigate,
    isCoinWatchlisted,
    toggleCoinWatchlist,
    setAlertModalCoin,
    showToast,
    systemStatus,
  } = useApp();

  const [detail, setDetail] = useState<CoinDetailResponse | null>(null);
  const [chartPoints, setChartPoints] = useState<CoinCandlePoint[]>([]);
  const [chartRange, setChartRange] = useState<(typeof CHART_RANGES)[number]>('24h');
  const [selectedVolWindow, setSelectedVolWindow] = useState<VolumeWindow>('1h');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!selectedCoinId || !systemStatus) return;
    if (!systemStatus.feedConfigured) {
      setLoading(false);
      setError('Live market feed requires CMC_API_KEY to be configured in your server environment secrets.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const json = await fetchJson<CoinDetailResponse>(`/api/coins/${selectedCoinId}?provider=${provider}`);
      setDetail(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load cryptocurrency details');
    } finally {
      setLoading(false);
    }
  }, [selectedCoinId, provider, systemStatus]);

  const loadChart = useCallback(async () => {
    if (!selectedCoinId || !systemStatus?.feedConfigured) return;
    try {
      const json = await fetchJson<{ points: CoinCandlePoint[] }>(
        `/api/coins/${selectedCoinId}/chart?range=${chartRange}&provider=${provider}`
      );
      setChartPoints(json.points || []);
    } catch {
      setChartPoints([]);
    }
  }, [selectedCoinId, chartRange, provider, systemStatus?.feedConfigured]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail, systemStatus?.lastCollectionAt]);

  useEffect(() => {
    void loadChart();
  }, [loadChart, systemStatus?.lastCollectionAt]);

  if (loading && !detail) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-xl bg-white dark:bg-[#111A2E]" />
        <div className="h-80 animate-pulse rounded-xl bg-white dark:bg-[#111A2E]" />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="rounded-xl border border-[#E5EAF2] bg-white p-8 text-center dark:border-slate-800 dark:bg-[#111A2E]">
        <h2 className="text-base font-bold">
          {error ? 'Real-Time Market Feed Not Active' : 'Cryptocurrency Not Found'}
        </h2>
        {error && (
          <p className="mt-1.5 text-xs text-[#687386] dark:text-slate-400 max-w-lg mx-auto">
            {error}
          </p>
        )}
        <button
          onClick={() => navigate('markets')}
          className="mt-4 rounded-lg bg-[#3861FB] px-4 py-2 text-xs font-semibold text-white"
        >
          Back to Markets
        </button>
      </div>
    );
  }

  const { coin } = detail;
  const starred = isCoinWatchlisted(coin.id);
  const isUp = (coin.percentChange24h ?? 0) >= 0;
  const chartColor = isUp ? '#16A36A' : '#E34D59';
  const resolutionLabel =
    chartPoints[0]?.source === 'cmc_ohlcv'
      ? 'OHLCV Candles'
      : 'UTC Price Snapshots';

  const handleCopySymbol = () => {
    navigator.clipboard?.writeText(coin.symbol);
    setCopied(true);
    showToast(`Copied ${coin.symbol}`);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => navigate('markets')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#687386] hover:text-[#3861FB] dark:text-slate-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Markets
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCopySymbol}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-3 py-1.5 text-xs font-medium text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#16A36A]" /> : <Copy className="h-3.5 w-3.5" />}
            Copy {coin.symbol}
          </button>

          <button
            onClick={() => toggleCoinWatchlist(coin.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-3 py-1.5 text-xs font-medium text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Star className={`h-3.5 w-3.5 ${starred ? 'fill-amber-500 text-amber-500' : ''}`} />
            {starred ? 'Watchlisted' : 'Add to Watchlist'}
          </button>

          <button
            onClick={() =>
              setAlertModalCoin({ id: coin.id, symbol: coin.symbol, name: coin.name, price: coin.price })
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3861FB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2950E8]"
          >
            <Bell className="h-3.5 w-3.5" />
            Create Alert
          </button>
        </div>
      </div>

      {/* Overview Header Card */}
      <section className="rounded-xl border border-[#E5EAF2] bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <CoinLogo logo={coin.logo} symbol={coin.symbol} name={coin.name} size={44} />
            <div>
              <div className="flex flex-wrap items-baseline gap-2">
                <h1 className="text-2xl font-bold text-[#14213D] dark:text-white">{coin.name}</h1>
                <span className="font-mono-num text-sm font-semibold text-[#687386] dark:text-slate-400">
                  {coin.symbol}
                </span>
              </div>
              <div className="mt-0.5 text-xs text-[#687386] dark:text-slate-400">
                Rank #{coin.rank} · Sector: {coin.sectors.join(', ')} · Asset #{coin.id}
              </div>
            </div>
          </div>

          <div className="text-right">
            <div className="font-mono-num text-3xl font-bold text-[#14213D] dark:text-white">
              {formatPrice(coin.price, currency, btcPriceUsd, ethPriceUsd)}
            </div>
            <div
              className={`mt-0.5 font-mono-num text-sm font-semibold ${
                isUp ? 'text-[#16A36A]' : 'text-[#E34D59]'
              }`}
            >
              {formatPercent(coin.percentChange24h)} (24h)
            </div>
          </div>
        </div>

        {/* Key Valuation Grid */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-4 border-t border-[#E5EAF2] pt-4 text-xs dark:border-slate-800">
          <div>
            <div className="text-[#687386] dark:text-slate-400">Market Cap</div>
            <div className="mt-1 font-mono-num font-semibold">
              {formatCompactCurrency(coin.marketCap, currency, btcPriceUsd, ethPriceUsd)}
            </div>
          </div>
          <div>
            <div className="text-[#687386] dark:text-slate-400">FDV</div>
            <div className="mt-1 font-mono-num font-semibold">
              {formatCompactCurrency(coin.fdv, currency, btcPriceUsd, ethPriceUsd)}
            </div>
          </div>
          <div>
            <div className="text-[#687386] dark:text-slate-400">24h Volume</div>
            <div className="mt-1 font-mono-num font-semibold">
              {formatCompactCurrency(coin.volume24h, currency, btcPriceUsd, ethPriceUsd)}
            </div>
          </div>
          <div>
            <div className="text-[#687386] dark:text-slate-400">Vol / Cap</div>
            <div className="mt-1 font-mono-num font-semibold">
              {(coin.volumeMarketCapRatio * 100).toFixed(2)}%
            </div>
          </div>
          <div>
            <div className="text-[#687386] dark:text-slate-400">Circulating Supply</div>
            <div className="mt-1 font-mono-num font-semibold">
              {formatCompactNumber(coin.circulatingSupply)}
            </div>
          </div>
          <div>
            <div className="text-[#687386] dark:text-slate-400">Total / Max Supply</div>
            <div className="mt-1 font-mono-num font-semibold">
              {formatCompactNumber(coin.totalSupply)} / {coin.maxSupply ? formatCompactNumber(coin.maxSupply) : '∞'}
            </div>
          </div>
          <div>
            <div className="text-[#687386] dark:text-slate-400">All-Time High</div>
            <div className="mt-1 font-mono-num font-semibold">
              {formatPrice(coin.ath, currency, btcPriceUsd, ethPriceUsd)}
            </div>
          </div>
          <div>
            <div className="text-[#687386] dark:text-slate-400">All-Time Low</div>
            <div className="mt-1 font-mono-num font-semibold">
              {formatPrice(coin.atl, currency, btcPriceUsd, ethPriceUsd)}
            </div>
          </div>
        </div>
      </section>

      {/* Cross-Feature CoinPulse Intelligence Indicator */}
      {coin.intelligence && (
        <CoinPulseIntelligenceCard symbol={coin.symbol} intelligence={coin.intelligence} />
      )}

      {/* Price Chart + Momentum Intelligence */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-[#E5EAF2] bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#14213D] dark:text-white">
                {coin.symbol} Price Action ({chartRange})
              </h2>
              <p className="text-xs text-[#687386] dark:text-slate-400">
                Resolution: {resolutionLabel} · {detail.snapshotCount} stored snapshots
              </p>
            </div>
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#F5F8FC] p-1 dark:bg-slate-900">
              {CHART_RANGES.map((r) => (
                <button
                  key={r}
                  onClick={() => setChartRange(r)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                    chartRange === r
                      ? 'bg-white text-[#3861FB] shadow-xs dark:bg-slate-800 dark:text-blue-400'
                      : 'text-[#687386] hover:text-[#14213D] dark:text-slate-400'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartPoints} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="coinPriceFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chartColor} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={chartColor} stopOpacity={0.01} />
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
                  tickFormatter={(v) => formatPrice(Number(v), currency, btcPriceUsd, ethPriceUsd)}
                  tick={{ fontSize: 11, fill: '#687386' }}
                  axisLine={false}
                  tickLine={false}
                  width={82}
                />
                <Tooltip
                  formatter={(v) => [
                    formatPrice(Number(v ?? 0), currency, btcPriceUsd, ethPriceUsd),
                    coin.symbol,
                  ]}
                  contentStyle={{ borderRadius: 8, borderColor: '#E5EAF2', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="price"
                  stroke={chartColor}
                  strokeWidth={2}
                  fill="url(#coinPriceFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Momentum Breakdown */}
        <div className="rounded-xl border border-[#E5EAF2] bg-white p-5 flex flex-col justify-between dark:border-slate-800 dark:bg-[#111A2E]">
          <div>
            <h2 className="text-base font-bold text-[#14213D] dark:text-white">
              CoinPulse Momentum Intelligence
            </h2>
            <p className="mt-0.5 text-xs text-[#687386] dark:text-slate-400">
              Quantitative 24h momentum & liquidity diagnostic
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <div className="text-xs font-medium text-[#687386] mb-1">Bullish Momentum Score</div>
                <MomentumIndicator
                  mode="bullish"
                  bullishScore={coin.bullishScore}
                  bearishScore={coin.bearishScore}
                  status={coin.momentumStatus}
                />
              </div>
              <div>
                <div className="text-xs font-medium text-[#687386] mb-1">Bearish Momentum Score</div>
                <MomentumIndicator
                  mode="bearish"
                  bullishScore={coin.bullishScore}
                  bearishScore={coin.bearishScore}
                  status={coin.momentumStatus}
                />
              </div>
            </div>

            {coin.momentumBreakdown && (
              <div className="mt-5 space-y-2 border-t border-[#E5EAF2] pt-4 text-xs dark:border-slate-800">
                <div className="flex justify-between">
                  <span className="text-[#687386]">Price Velocity (35%)</span>
                  <span className="font-mono-num font-semibold">{coin.momentumBreakdown.priceMomentumFactor}/100</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#687386]">Acceleration (20%)</span>
                  <span className="font-mono-num font-semibold">{coin.momentumBreakdown.accelerationFactor}/100</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#687386]">Volume Expansion (20%)</span>
                  <span className="font-mono-num font-semibold">{coin.momentumBreakdown.volumeExpansionFactor}/100</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#687386]">Liquidity Tier (15%)</span>
                  <span className="font-mono-num font-semibold">{coin.momentumBreakdown.liquidityTierFactor}/100</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#687386]">TF Consistency (10%)</span>
                  <span className="font-mono-num font-semibold">{coin.momentumBreakdown.consistencyFactor}/100</span>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-[#E5EAF2] pt-3 text-xs dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-[#687386]">vs {coin.sector} Avg (24h)</span>
              <span
                className={`font-mono-num font-semibold ${
                  (coin.percentChange24h ?? 0) >= detail.sectorAvgChange24h
                    ? 'text-[#16A36A]'
                    : 'text-[#E34D59]'
                }`}
              >
                {formatPercent((coin.percentChange24h ?? 0) - detail.sectorAvgChange24h)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Early Momentum Finder Explainable Analysis */}
      {detail.earlyMomentum && (() => {
        const em = detail.earlyMomentum;
        const isBearishDom = em.dominantDirection === 'Bearish';
        const activeBreakdown = isBearishDom ? em.bearishBreakdown : em.bullishBreakdown;
        const activeLabel = isBearishDom ? 'Bearish' : 'Bullish';

        const factorRows = [
          { label: 'Momentum Acceleration', val: activeBreakdown.accelerationPts, max: 25 },
          { label: 'Volume Expansion', val: activeBreakdown.volumeExpansionPts, max: 25 },
          { label: 'Short-Term Early Move', val: activeBreakdown.shortTermMomentumPts, max: 20 },
          { label: 'Relative Sector Perf', val: activeBreakdown.relativeSectorPts, max: 10 },
          { label: 'Price Consistency', val: activeBreakdown.consistencyPts, max: 10 },
          { label: 'Liquidity Quality', val: activeBreakdown.liquidityPts, max: 10 },
        ];

        return (
          <section className="rounded-xl border border-[#E5EAF2] bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111A2E]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Compass className="h-4 w-4 text-[#3861FB]" />
                  <h2 className="text-base font-bold text-[#14213D] dark:text-white">
                    Early Momentum Finder Analysis
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-[#687386] dark:text-slate-400">
                  Developing multi-factor price, acceleration, volume, and structure evaluation · Detected {formatRelativeTime(em.detectedAtUtc)}
                </p>
              </div>

              <button
                onClick={() => navigate('early-momentum')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-3 py-1.5 text-xs font-semibold text-[#3861FB] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400"
              >
                Open Early Momentum Finder
              </button>
            </div>

            {em.isStaleData && em.staleNote && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-300/60 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Stale Data Warning: {em.staleNote}. Early momentum readings may lag current execution prices.</span>
              </div>
            )}

            {em.status === 'insufficient_data' ? (
              <div className="rounded-lg border border-[#E5EAF2] bg-[#F5F8FC]/60 p-4 text-xs text-[#687386] dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                <strong className="text-[#14213D] dark:text-white">Insufficient Data:</strong> {em.detectionReasons[0]}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Column 1: Scores, Classification & Why Detected */}
                <div className="space-y-3 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC]/60 p-4 dark:border-slate-800 dark:bg-slate-900/40">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-[11px] text-[#687386] dark:text-slate-400">Early Bullish Score</div>
                      <div className="mt-0.5 font-mono-num text-xl font-bold text-[#16A36A]">
                        {em.earlyBullishScore ?? '—'}<span className="text-xs font-normal text-[#687386]">/100</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#687386] dark:text-slate-400">Early Bearish Score</div>
                      <div className="mt-0.5 font-mono-num text-xl font-bold text-[#E34D59]">
                        {em.earlyBearishScore ?? '—'}<span className="text-xs font-normal text-[#687386]">/100</span>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[#E5EAF2] pt-2.5 text-xs dark:border-slate-800">
                    <div className="text-[#687386] dark:text-slate-400">Classification</div>
                    <div
                      className={`mt-0.5 font-bold ${
                        em.classification.includes('Bullish')
                          ? 'text-[#16A36A]'
                          : em.classification.includes('Bearish')
                          ? 'text-[#E34D59]'
                          : em.classification === 'Momentum Weakening'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[#14213D] dark:text-white'
                      }`}
                    >
                      {em.classification}
                    </div>
                  </div>

                  <div className="border-t border-[#E5EAF2] pt-2.5 text-xs dark:border-slate-800">
                    <div className="font-semibold text-[#14213D] dark:text-white mb-1.5">
                      Why This Coin Was Detected
                    </div>
                    <ul className="space-y-1 text-[#687386] dark:text-slate-300 list-disc pl-4">
                      {em.detectionReasons.map((reason, idx) => (
                        <li key={idx}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Column 2: 6-Factor Score Breakdown */}
                <div className="rounded-lg border border-[#E5EAF2] bg-white p-4 dark:border-slate-800 dark:bg-slate-900/30">
                  <div className="flex items-center justify-between text-xs mb-3">
                    <span className="font-semibold text-[#14213D] dark:text-white">
                      {activeLabel} Factor Breakdown (100 pts)
                    </span>
                    <span className="text-[11px] text-[#687386] dark:text-slate-400">
                      {em.consistencyLabel}
                    </span>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    {factorRows.map((row) => {
                      const pct = Math.round((row.val / row.max) * 100);
                      return (
                        <div key={row.label}>
                          <div className="flex justify-between mb-1">
                            <span className="text-[#687386] dark:text-slate-400">{row.label}</span>
                            <span className="font-mono-num font-semibold text-[#14213D] dark:text-white">
                              {row.val}/{row.max}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F5F8FC] dark:bg-slate-800">
                            <div
                              style={{ width: `${pct}%` }}
                              className={`h-full ${isBearishDom ? 'bg-[#E34D59]' : 'bg-[#3861FB]'}`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Column 3: Short-Term Windows, Relative Perf & OHLCV Structure */}
                <div className="space-y-3 rounded-lg border border-[#E5EAF2] bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900/30">
                  <div>
                    <div className="font-semibold text-[#14213D] dark:text-white mb-2">
                      Short-Term Progression
                    </div>
                    <div className="grid grid-cols-5 gap-1.5 text-center">
                      {(
                        [
                          ['5m', em.change5m],
                          ['10m', em.change10m],
                          ['15m', em.change15m],
                          ['30m', em.change30m],
                          ['1h', em.change1h],
                        ] as const
                      ).map(([lbl, val]) => (
                        <div
                          key={lbl}
                          className="rounded border border-[#E5EAF2] bg-[#F5F8FC]/60 py-1.5 dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="text-[10px] text-[#687386]">{lbl}</div>
                          <div
                            className={`font-mono-num font-semibold ${
                              val === null
                                ? 'text-[#687386]'
                                : val >= 0
                                ? 'text-[#16A36A]'
                                : 'text-[#E34D59]'
                            }`}
                          >
                            {formatPercent(val)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-[#E5EAF2] pt-2.5 dark:border-slate-800">
                    <div>
                      <div className="text-[11px] text-[#687386]">vs {coin.sector} (1h)</div>
                      <div
                        className={`font-mono-num font-semibold ${
                          (em.relativeSectorPct ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                        }`}
                      >
                        {formatPercent(em.relativeSectorPct)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#687386]">vs Market Avg (1h)</div>
                      <div
                        className={`font-mono-num font-semibold ${
                          (em.relativeMarketPct ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                        }`}
                      >
                        {formatPercent(em.relativeMarketPct)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#687386]">Liquidity Status</div>
                      <div className="font-semibold text-[#14213D] dark:text-white">{em.liquidityStatus}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#687386]">Vol Ratio / Accel</div>
                      <div className="font-mono-num font-semibold text-[#14213D] dark:text-white">
                        {em.volumeRatio !== null ? `${em.volumeRatio.toFixed(2)}x` : '—'} ·{' '}
                        {em.accelerationPp !== null
                          ? `${em.accelerationPp > 0 ? '+' : ''}${em.accelerationPp.toFixed(2)}pp`
                          : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[#E5EAF2] pt-2.5 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="text-[#687386]">OHLCV Price Structure</span>
                      <span className="font-semibold text-[#14213D] dark:text-white">
                        {em.priceStructure.structureLabel}
                      </span>
                    </div>
                    {em.priceStructure.status === 'ohlcv_verified' ? (
                      <div className="mt-1 grid grid-cols-2 gap-1 text-[11px] font-mono-num text-[#687386] dark:text-slate-400">
                        <span>SMA5: {formatPrice(em.priceStructure.smaShort, currency, btcPriceUsd, ethPriceUsd)}</span>
                        <span>SMA14: {formatPrice(em.priceStructure.smaLong, currency, btcPriceUsd, ethPriceUsd)}</span>
                        <span>High: {formatPrice(em.priceStructure.recentHigh, currency, btcPriceUsd, ethPriceUsd)}</span>
                        <span>Low: {formatPrice(em.priceStructure.recentLow, currency, btcPriceUsd, ethPriceUsd)}</span>
                      </div>
                    ) : (
                      <div className="mt-1 text-[11px] text-[#687386] dark:text-slate-400">
                        Verified OHLCV candles unavailable for this interval — no breakout levels fabricated.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {/* Unusual Volume & Participation Analysis */}
      {detail.unusualVolumeWindows && (() => {
        const activeUv = detail.unusualVolumeWindows[selectedVolWindow];
        const isUvValid = activeUv && activeUv.status === 'valid' && activeUv.volumeRatio !== null;
        return (
          <section className="rounded-xl border border-[#E5EAF2] bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111A2E]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#14213D] dark:text-white">
                  Unusual Volume &amp; Participation Analysis
                </h2>
                <p className="mt-0.5 text-xs text-[#687386] dark:text-slate-400">
                  Equal-duration volume comparison against historical baseline (research observation only)
                </p>
              </div>
              <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#F5F8FC] p-1 dark:bg-slate-900">
                {VOLUME_WINDOWS.map((vw) => (
                  <button
                    key={vw.key}
                    onClick={() => setSelectedVolWindow(vw.key)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                      selectedVolWindow === vw.key
                        ? 'bg-white text-[#3861FB] shadow-xs dark:bg-slate-800 dark:text-blue-400'
                        : 'text-[#687386] hover:text-[#14213D] dark:text-slate-400'
                    }`}
                  >
                    {vw.key}
                  </button>
                ))}
              </div>
            </div>

            {!isUvValid ? (
              <div className="rounded-lg border border-[#E5EAF2] bg-[#F5F8FC]/60 p-4 text-xs text-[#687386] dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                <strong>Insufficient volume history</strong> for the {selectedVolWindow} comparable window. CoinPulse never fabricates missing historical volume baselines.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg border border-[#E5EAF2] bg-[#F5F8FC]/60 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="text-[#687386] dark:text-slate-400">
                      Current {selectedVolWindow} Volume
                    </div>
                    <div className="mt-1 font-mono-num text-sm font-bold text-[#14213D] dark:text-white">
                      {formatCompactCurrency(activeUv.currentWindowVolume, currency, btcPriceUsd, ethPriceUsd)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#E5EAF2] bg-[#F5F8FC]/60 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="text-[#687386] dark:text-slate-400">
                      Previous {selectedVolWindow} Volume
                    </div>
                    <div className="mt-1 font-mono-num text-sm font-bold text-[#14213D] dark:text-white">
                      {formatCompactCurrency(activeUv.previousWindowVolume, currency, btcPriceUsd, ethPriceUsd)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#E5EAF2] bg-[#F5F8FC]/60 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="text-[#687386] dark:text-slate-400">
                      Avg Historical ({selectedVolWindow})
                    </div>
                    <div className="mt-1 font-mono-num text-sm font-bold text-[#14213D] dark:text-white">
                      {formatCompactCurrency(activeUv.averageHistoricalVolume, currency, btcPriceUsd, ethPriceUsd)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#E5EAF2] bg-[#F5F8FC]/60 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="text-[#687386] dark:text-slate-400">Volume Ratio</div>
                    <div
                      className={`mt-1 font-mono-num text-sm font-bold ${
                        activeUv.patternClassification === 'Bearish Volume Expansion'
                          ? 'text-[#E34D59]'
                          : activeUv.volumeRatio! >= 3
                          ? 'text-[#3861FB]'
                          : activeUv.volumeRatio! >= 1.5
                          ? 'text-[#16A36A]'
                          : 'text-[#14213D] dark:text-white'
                      }`}
                    >
                      {activeUv.volumeRatio!.toFixed(2)}x baseline
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#E5EAF2] bg-[#F5F8FC]/60 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="text-[#687386] dark:text-slate-400">Volume Increase</div>
                    <div
                      className={`mt-1 font-mono-num text-sm font-bold ${
                        (activeUv.volumeIncreasePct ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                      }`}
                    >
                      {formatPercent(activeUv.volumeIncreasePct)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#E5EAF2] bg-[#F5F8FC]/60 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="text-[#687386] dark:text-slate-400">Volume Anomaly Score</div>
                    <div className="mt-1 font-mono-num text-sm font-bold text-[#3861FB]">
                      {activeUv.volumeAnomalyScore ?? 0} / 100
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-[#E5EAF2] bg-[#EAF1FF]/40 p-4 text-xs space-y-2 dark:border-slate-800 dark:bg-blue-950/25">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#14213D] dark:text-white">
                      {activeUv.detectionLevel}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#687386] dark:text-slate-400">
                      {activeUv.sampleCount} comparable samples
                    </span>
                  </div>
                  <div
                    className={`font-semibold ${
                      activeUv.patternClassification === 'Bullish Volume Expansion'
                        ? 'text-[#16A36A]'
                        : activeUv.patternClassification === 'Bearish Volume Expansion'
                        ? 'text-[#E34D59]'
                        : activeUv.patternClassification === 'Positive Volume Divergence'
                        ? 'text-[#3861FB]'
                        : 'text-[#14213D] dark:text-slate-200'
                    }`}
                  >
                    {activeUv.patternClassification}
                  </div>
                  <p className="text-[#687386] dark:text-slate-300 leading-relaxed">
                    {activeUv.priceVolumeObservation}
                  </p>
                  <div className="border-t border-[#E5EAF2] pt-2 text-[11px] text-[#687386] dark:border-slate-800 dark:text-slate-400">
                    Source: {activeUv.dataSourceType === 'ohlcv' ? 'Historical OHLCV' : 'UTC Snapshots'}
                    {activeUv.sameTimeOfDayUsed ? ' · Same-time-of-day weighted' : ''} · Analytical observation only
                  </div>
                </div>
              </div>
            )}

            {/* Multi-Window Volume Ratio Matrix */}
            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 pt-1">
              {VOLUME_WINDOWS.map((vw) => {
                const wData = detail.unusualVolumeWindows?.[vw.key];
                const valid = wData && wData.status === 'valid' && wData.volumeRatio !== null;
                return (
                  <button
                    key={vw.key}
                    onClick={() => setSelectedVolWindow(vw.key)}
                    className={`rounded-lg border p-2 text-left transition-colors ${
                      selectedVolWindow === vw.key
                        ? 'border-[#3861FB] bg-[#EAF1FF]/50 dark:bg-blue-950/30'
                        : 'border-[#E5EAF2] bg-[#F5F8FC]/50 dark:border-slate-800 dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="text-[10px] font-medium text-[#687386] dark:text-slate-400">
                      {vw.key} ratio
                    </div>
                    <div
                      className={`mt-0.5 font-mono-num text-xs font-bold ${
                        !valid
                          ? 'text-[#687386]'
                          : wData.volumeRatio! >= 3
                          ? 'text-[#3861FB]'
                          : wData.volumeRatio! >= 1.5
                          ? 'text-[#16A36A]'
                          : 'text-[#14213D] dark:text-white'
                      }`}
                    >
                      {valid ? `${wData.volumeRatio!.toFixed(2)}x` : 'Insufficient'}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })()}

      {/* Multi-Timeframe Matrix */}
      <section className="rounded-xl border border-[#E5EAF2] bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
        <h2 className="text-base font-bold text-[#14213D] dark:text-white mb-3">
          Snapshot Performance Across All 24 Timeframes
        </h2>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
          {TIMEFRAME_OPTIONS.map((tf) => {
            const entry = detail.timeframeChanges[tf.key];
            const pct = entry?.pct ?? null;
            return (
              <div
                key={tf.key}
                className="rounded-lg border border-[#E5EAF2] bg-[#F5F8FC]/60 p-2.5 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div className="text-[11px] font-medium text-[#687386] dark:text-slate-400">
                  {tf.shortLabel}
                </div>
                <div
                  className={`mt-1 font-mono-num text-xs font-bold ${
                    pct === null
                      ? 'text-[#687386]'
                      : pct >= 0
                      ? 'text-[#16A36A]'
                      : 'text-[#E34D59]'
                  }`}
                >
                  {pct === null ? 'Insufficient' : formatPercent(pct)}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* About & Sector Peers */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#E5EAF2] bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
          <h2 className="text-base font-bold text-[#14213D] dark:text-white mb-2">
            Asset Summary
          </h2>
          <p className="text-xs leading-relaxed text-[#687386] dark:text-slate-300">
            {detail.description}
          </p>
        </div>

        <div className="rounded-xl border border-[#E5EAF2] bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
          <h2 className="text-base font-bold text-[#14213D] dark:text-white mb-3">
            {coin.sector} Sector Peers
          </h2>
          <div className="space-y-2">
            {detail.sectorPeers.map((peer) => (
              <button
                key={peer.id}
                onClick={() => navigate('coin', { coinId: peer.id })}
                className="flex w-full items-center justify-between rounded-lg border border-[#E5EAF2] px-3 py-2 text-xs hover:border-[#3861FB] dark:border-slate-800"
              >
                <div className="flex items-center gap-2">
                  <CoinLogo logo={peer.logo} symbol={peer.symbol} name={peer.name} size={20} />
                  <span className="font-semibold text-[#14213D] dark:text-white">{peer.name}</span>
                  <span className="text-[#687386]">{peer.symbol}</span>
                </div>
                <div className="flex items-center gap-3 font-mono-num">
                  <span>{formatPrice(peer.price, currency, btcPriceUsd, ethPriceUsd)}</span>
                  <span
                    className={
                      (peer.percentChange24h ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                    }
                  >
                    {formatPercent(peer.percentChange24h)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
