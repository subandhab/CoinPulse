import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { CoinPulseIntelligenceData } from '../types/market.ts';
import { formatPercent, formatRelativeTime } from '../utils/format.ts';

interface CoinPulseIntelligenceCardProps {
  symbol: string;
  intelligence: CoinPulseIntelligenceData;
}

export function getIntelligenceTextColor(classification: CoinPulseIntelligenceData['classification']): string {
  switch (classification) {
    case 'Bullish Momentum + High Volume':
    case 'Bullish Acceleration + Volume Expansion':
    case 'Emerging Bullish Momentum':
      return 'text-[#16A36A] dark:text-emerald-400';
    case 'Bearish Momentum + High Volume':
    case 'Bearish Acceleration + Volume Expansion':
    case 'Emerging Bearish Momentum':
      return 'text-[#E34D59] dark:text-rose-400';
    case 'Momentum Weakening':
      return 'text-amber-600 dark:text-amber-400';
    case 'Neutral':
    default:
      return 'text-[#687386] dark:text-slate-300';
  }
}

export function getFreshnessColor(freshness: CoinPulseIntelligenceData['dataFreshness']): string {
  switch (freshness) {
    case 'Live':
      return 'text-[#16A36A] dark:text-emerald-400';
    case 'Cached':
      return 'text-[#3861FB] dark:text-blue-400';
    case 'Stale':
      return 'text-amber-600 dark:text-amber-400';
    default:
      return 'text-[#3861FB] dark:text-blue-400';
  }
}

export const CoinPulseIntelligenceCard: React.FC<CoinPulseIntelligenceCardProps> = ({
  symbol,
  intelligence,
}) => {
  const clsColor = getIntelligenceTextColor(intelligence.classification);
  const dirColor =
    intelligence.momentumDirection === 'Bullish'
      ? 'text-[#16A36A] dark:text-emerald-400'
      : intelligence.momentumDirection === 'Bearish'
      ? 'text-[#E34D59] dark:text-rose-400'
      : 'text-[#687386] dark:text-slate-300';
  const freshColor = getFreshnessColor(intelligence.dataFreshness);

  return (
    <section className="rounded-xl border border-[#E5EAF2] bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111A2E]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#3861FB] dark:text-blue-400">
            CoinPulse Intelligence · {symbol}
          </div>
          <h2 className={`mt-0.5 text-lg font-bold tracking-tight ${clsColor}`}>
            {intelligence.classification}
          </h2>
        </div>

        <div className="text-right text-xs">
          <div className="text-[#687386] dark:text-slate-400">Data Quality &amp; Freshness</div>
          <div className={`mt-0.5 font-semibold ${freshColor}`}>
            {intelligence.dataQualityStatus} · {intelligence.dataSource}
          </div>
        </div>
      </div>

      {intelligence.isStaleData && intelligence.staleNote && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-300/60 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{intelligence.staleNote}</span>
        </div>
      )}

      {/* 7-Field Cross-Feature Matrix */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 border-t border-[#E5EAF2] pt-4 text-xs dark:border-slate-800">
        <div>
          <div className="text-[#687386] dark:text-slate-400">Momentum Direction</div>
          <div className={`mt-1 font-bold ${dirColor}`}>{intelligence.momentumDirection}</div>
        </div>

        <div>
          <div className="text-[#687386] dark:text-slate-400">Acceleration Status</div>
          <div className="mt-1 font-semibold text-[#14213D] dark:text-white">
            {intelligence.accelerationStatus}
          </div>
        </div>

        <div>
          <div className="text-[#687386] dark:text-slate-400">Volume Status</div>
          <div className="mt-1 font-semibold text-[#14213D] dark:text-white">
            {intelligence.volumeStatus}
          </div>
        </div>

        <div>
          <div className="text-[#687386] dark:text-slate-400">Early Momentum Score</div>
          <div className="mt-1 font-mono-num font-bold text-[#3861FB] dark:text-blue-400">
            {intelligence.earlyMomentumScore !== null
              ? `${intelligence.earlyMomentumScore}/100`
              : 'Insufficient Data'}
          </div>
        </div>

        <div>
          <div className="text-[#687386] dark:text-slate-400">Liquidity Status</div>
          <div
            className={`mt-1 font-semibold ${
              intelligence.liquidityStatus === 'High Liquidity'
                ? 'text-[#16A36A] dark:text-emerald-400'
                : intelligence.liquidityStatus === 'Low Liquidity'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-[#14213D] dark:text-white'
            }`}
          >
            {intelligence.liquidityStatus}
          </div>
        </div>

        <div>
          <div className="text-[#687386] dark:text-slate-400">Data Freshness</div>
          <div className={`mt-1 font-semibold ${freshColor}`}>
            {intelligence.dataFreshness} ({formatRelativeTime(intelligence.lastUpdatedUtc)})
          </div>
        </div>
      </div>

      {/* Data Transparency Footer */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-t border-[#E5EAF2] pt-3 text-[11px] text-[#687386] dark:border-slate-800 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-num">
          <span>
            Timeframe: <strong className="text-[#14213D] dark:text-slate-200">{intelligence.timeframe}</strong>
          </span>
          <span>
            Price Δ: <strong className="text-[#14213D] dark:text-slate-200">{formatPercent(intelligence.underlyingMetrics.priceChangePct)}</strong>
          </span>
          <span>
            Accel:{' '}
            <strong className="text-[#14213D] dark:text-slate-200">
              {intelligence.underlyingMetrics.accelerationPp !== null
                ? `${intelligence.underlyingMetrics.accelerationPp > 0 ? '+' : ''}${intelligence.underlyingMetrics.accelerationPp.toFixed(2)} pp`
                : 'Insufficient'}
            </strong>
          </span>
          <span>
            Vol Ratio:{' '}
            <strong className="text-[#14213D] dark:text-slate-200">
              {intelligence.underlyingMetrics.volumeRatio !== null
                ? `${intelligence.underlyingMetrics.volumeRatio.toFixed(2)}x`
                : 'Insufficient'}
            </strong>
          </span>
          <span>
            Vol/Cap:{' '}
            <strong className="text-[#14213D] dark:text-slate-200">
              {intelligence.underlyingMetrics.volumeMarketCapRatioPct.toFixed(2)}%
            </strong>
          </span>
        </div>

        <div className="font-mono-num">
          Updated UTC: {intelligence.lastUpdatedUtc.replace('T', ' ').slice(0, 19)}Z
        </div>
      </div>
    </section>
  );
};
