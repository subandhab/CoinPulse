import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Compass, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { CoinMarketItem, EarlyMomentumFilters } from '../types/market.ts';
import { formatPercent, formatPrice } from '../utils/format.ts';
import { CoinLogo } from './CoinLogo.tsx';
import { fetchJson } from '../utils/api.ts';

interface EarlyWidgetResponse {
  items: CoinMarketItem[];
  totalCount: number;
  summary: {
    strongDevelopingBullish: number;
    emergingBullish: number;
    strongDevelopingBearish: number;
    emergingBearish: number;
  };
  detectedAtUtc: string;
  dataMode?: string;
  dataSource?: string;
  dataQualityStatus?: string;
}

export const EarlyMomentumWidget: React.FC = () => {
  const { provider, currency, btcPriceUsd, ethPriceUsd, capThresholds, navigate, systemStatus } =
    useApp();

  const [tab, setTab] = useState<'bullish' | 'bearish'>('bullish');
  const [timeframe, setTimeframe] = useState<EarlyMomentumFilters['timeframe']>('15m');
  const [data, setData] = useState<EarlyWidgetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadWidget = useCallback(async () => {
    if (!systemStatus) return;
    if (!systemStatus.feedConfigured) {
      setLoading(false);
      setError('Live market feed requires CMC_API_KEY to be configured in your server environment secrets.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const json = await fetchJson<EarlyWidgetResponse>('/api/early-momentum', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          tab,
          filters: {
            timeframe,
            rankMode: 'top500',
            liquidityTier: 'adequate',
            excludeStablecoins: true,
            excludeWrapped: true,
          },
          capThresholds,
          page: 1,
          pageSize: 8,
        }),
      });
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Early Momentum Finder');
    } finally {
      setLoading(false);
    }
  }, [provider, tab, timeframe, capThresholds, systemStatus]);

  useEffect(() => {
    void loadWidget();
  }, [loadWidget, systemStatus?.lastCollectionAt]);

  return (
    <section className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5EAF2] px-5 py-4 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[#3861FB]" />
            <h2 className="text-base font-bold text-[#14213D] dark:text-white">
              Early Momentum Finder
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#687386] dark:text-slate-400">
            Surfaces developing bullish &amp; bearish setups before major price expansion ({timeframe} window)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-[#F5F8FC] p-0.5 text-xs dark:bg-slate-900">
            <button
              onClick={() => setTab('bullish')}
              className={`rounded-md px-3 py-1 font-semibold transition-colors whitespace-nowrap ${
                tab === 'bullish'
                  ? 'bg-white text-[#16A36A] shadow-xs dark:bg-slate-800'
                  : 'text-[#687386] hover:text-[#14213D] dark:text-slate-400'
              }`}
            >
              Early Bullish
            </button>
            <button
              onClick={() => setTab('bearish')}
              className={`rounded-md px-3 py-1 font-semibold transition-colors whitespace-nowrap ${
                tab === 'bearish'
                  ? 'bg-white text-[#E34D59] shadow-xs dark:bg-slate-800'
                  : 'text-[#687386] hover:text-[#14213D] dark:text-slate-400'
              }`}
            >
              Early Bearish
            </button>
          </div>

          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as EarlyMomentumFilters['timeframe'])}
            aria-label="Early Momentum Timeframe"
            className="h-8 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium text-[#14213D] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="5m">5m</option>
            <option value="10m">10m</option>
            <option value="15m">15m</option>
            <option value="30m">30m</option>
            <option value="1h">1h</option>
          </select>

          <button
            onClick={() => void loadWidget()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5EAF2] bg-white text-[#687386] hover:text-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            title="Refresh Early Momentum"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={() => navigate('early-momentum')}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#3861FB] px-3 text-xs font-semibold text-white hover:bg-[#2950E8] whitespace-nowrap"
          >
            Open Early Momentum Page
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E5EAF2] bg-[#F5F8FC] text-[#687386] dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
            <tr>
              <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Rank</th>
              <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Coin</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Price</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">5m %</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">15m %</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Accel</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Vol Ratio</th>
              <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Rel Sector</th>
              <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">Early Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
            {loading && !data ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={9} className="px-4 py-3">
                    <div className="h-4 animate-pulse rounded bg-[#F5F8FC] dark:bg-slate-800" />
                  </td>
                </tr>
              ))
            ) : !data || data.items.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-xs text-[#687386]">
                  {error || `No early ${tab} momentum candidates detected in this window.`}
                </td>
              </tr>
            ) : (
              data.items.map((coin) => {
                const em = coin.earlyMomentum;
                const score =
                  tab === 'bearish' ? em?.earlyBearishScore ?? null : em?.earlyBullishScore ?? null;
                const acc = em?.accelerationPp;
                return (
                  <tr
                    key={coin.id}
                    onClick={() => navigate('coin', { coinId: coin.id })}
                    className="cursor-pointer hover:bg-[#F5F8FC]/85 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-2.5 font-mono-num text-[#687386] dark:text-slate-400">
                      #{coin.rank}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <CoinLogo logo={coin.logo} symbol={coin.symbol} name={coin.name} size={22} />
                        <div>
                          <div className="font-semibold text-[#14213D] dark:text-white truncate max-w-[130px]">
                            {coin.name}
                          </div>
                          <div className="text-[11px] text-[#687386] dark:text-slate-400">
                            {coin.symbol} · {coin.sector}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-medium text-[#14213D] dark:text-slate-200 whitespace-nowrap">
                      {formatPrice(coin.price, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono-num whitespace-nowrap ${
                        (em?.change5m ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                      }`}
                    >
                      {formatPercent(em?.change5m)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono-num whitespace-nowrap ${
                        (em?.change15m ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                      }`}
                    >
                      {formatPercent(em?.change15m)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono-num font-semibold whitespace-nowrap ${
                        acc === null || acc === undefined
                          ? 'text-[#687386]'
                          : acc >= 0
                          ? 'text-[#16A36A]'
                          : 'text-[#E34D59]'
                      }`}
                    >
                      {acc === null || acc === undefined
                        ? '—'
                        : `${acc > 0 ? '+' : ''}${acc.toFixed(2)} pp`}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#3861FB] dark:text-blue-400 whitespace-nowrap">
                      {em?.volumeRatio !== null && em?.volumeRatio !== undefined
                        ? `${em.volumeRatio.toFixed(2)}x`
                        : '—'}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono-num whitespace-nowrap ${
                        (em?.relativeSectorPct ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                      }`}
                    >
                      {formatPercent(em?.relativeSectorPct)}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div
                        className={`font-mono-num font-bold ${
                          tab === 'bullish'
                            ? 'text-[#16A36A] dark:text-emerald-400'
                            : 'text-[#E34D59] dark:text-rose-400'
                        }`}
                      >
                        {score !== null ? `${score}/100` : 'Insufficient Data'}
                      </div>
                      <div className="text-[10px] text-[#687386] dark:text-slate-400">
                        {em?.classification}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {data && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF2] px-5 py-2.5 text-xs text-[#687386] dark:border-slate-800 dark:text-slate-400">
          <span>
            Showing top {data.items.length} of <strong className="font-mono-num text-[#14213D] dark:text-white">{data.totalCount}</strong> qualifying assets · Timeframe {timeframe} · {data.dataSource || 'CoinPulse Market Engine'} ·{' '}
            <strong className="text-[#14213D] dark:text-slate-200">{data.dataQualityStatus || 'Live'}</strong>
          </span>
          <span className="font-mono-num">
            Updated {data.detectedAtUtc.slice(11, 19)}Z
          </span>
        </div>
      )}
    </section>
  );
};
