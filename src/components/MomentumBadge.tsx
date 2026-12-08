import React from 'react';
import type { MomentumLabel } from '../types/market.ts';

interface MomentumIndicatorProps {
  mode: 'bullish' | 'bearish' | 'auto';
  bullishScore: number | null;
  bearishScore: number | null;
  status: MomentumLabel;
  compact?: boolean;
}

export const MomentumIndicator: React.FC<MomentumIndicatorProps> = ({
  mode,
  bullishScore,
  bearishScore,
  status,
  compact = false,
}) => {
  if (bullishScore === null || bearishScore === null || status === 'Insufficient Data') {
    return (
      <div className="text-xs text-[#687386] dark:text-slate-400">
        Insufficient history
      </div>
    );
  }

  const useBearish =
    mode === 'bearish' ||
    (mode === 'auto' && bearishScore > bullishScore && status.includes('Bearish'));
  const score = useBearish ? bearishScore : bullishScore;

  const isBull = !useBearish && status.includes('Bullish');
  const isBear = useBearish && status.includes('Bearish');

  const colorClass = isBull
    ? 'text-[#16A36A] dark:text-emerald-400'
    : isBear
    ? 'text-[#E34D59] dark:text-rose-400'
    : 'text-[#687386] dark:text-slate-400';

  const barBgClass = isBull
    ? 'bg-[#16A36A]'
    : isBear
    ? 'bg-[#E34D59]'
    : 'bg-[#94A3B8]';

  const shortLabel = status
    .replace('Very Strong ', 'V. Strong ')
    .replace(' Momentum', '');

  return (
    <div className="min-w-[116px]">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className={`font-medium truncate ${colorClass}`} title={status}>
          {compact ? shortLabel : status}
        </span>
        <span className={`font-mono-num font-semibold ${colorClass}`}>
          {score}
        </span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E5EAF2] dark:bg-slate-800">
        <div
          className={`h-full rounded-full transition-all ${barBgClass}`}
          style={{ width: `${Math.max(4, Math.min(100, score))}%` }}
        />
      </div>
    </div>
  );
};
