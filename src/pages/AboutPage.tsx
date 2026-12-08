import React from 'react';
import { useApp } from '../context/AppContext.tsx';

export const AboutPage: React.FC = () => {
  const { navigate } = useApp();

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E5EAF2] bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#14213D] dark:text-white">
            About CoinPulse
          </h1>
          <p className="mt-1 text-sm text-[#687386] dark:text-slate-400">
            Find the Momentum. Discover Your Next Trade.
          </p>
        </div>
        <div className="rounded-lg bg-white px-2 py-1">
          <img
            src="/assets/aistudio/d6ee9e94-1d9e-4242-a8d2-0393005f1ccc_072b3330.png"
            alt="CoinPulse — Find the Momentum. Discover Your Next Trade."
            className="h-14 sm:h-16 w-auto object-contain"
          />
        </div>
      </div>

      <section className="rounded-xl border border-[#E5EAF2] bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-[#111A2E]">
        <h2 className="text-base font-bold text-[#14213D] dark:text-white">
          Platform Architecture &amp; Data Integrity
        </h2>
        <p className="text-sm leading-relaxed text-[#687386] dark:text-slate-300">
          CoinPulse is a real-time cryptocurrency market scanner and momentum research terminal powered by our centralized Node.js market ingestion pipeline with TTL caching, request deduplication, rate-limit protection, and automatic backoff retries.
        </p>
        <p className="text-sm leading-relaxed text-[#687386] dark:text-slate-300">
          Live rankings, market capitalizations, trading volumes, and sector classifications are synchronized continuously and combined with UTC historical snapshots so multi-timeframe momentum calculations stay verifiable and transparent.
        </p>
      </section>

      <section className="rounded-xl border border-[#E5EAF2] bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-[#111A2E]">
        <h2 className="text-base font-bold text-[#14213D] dark:text-white">
          UTC Price Snapshot Engine
        </h2>
        <p className="text-sm leading-relaxed text-[#687386] dark:text-slate-300">
          Standard market APIs provide only fixed intervals such as 1h, 24h, and 7d. CoinPulse records periodic UTC price snapshots in <code className="font-mono text-xs">price_snapshots</code> indexed by coin ID and timestamp. When scanning custom windows (such as 5m, 10m, 15m, 20m, 30m, 45m, 90m, 2h, 4h, 6h, 8h, 12h, 2d, or 4w), CoinPulse retrieves the closest valid snapshot within tolerance and computes:
        </p>
        <div className="rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] p-3 font-mono text-xs text-[#14213D] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
          Percentage Change = ((Current Price - Starting Price) / Starting Price) × 100
        </div>
        <p className="text-sm leading-relaxed text-[#687386] dark:text-slate-300">
          CoinPulse never substitutes 1h or 24h changes for missing custom timeframes. If sufficient historical snapshots have not yet accumulated for a requested window, the scanner displays <strong>Collecting data</strong> or <strong>Insufficient history</strong>.
        </p>
      </section>

      <section className="rounded-xl border border-[#E5EAF2] bg-white p-6 space-y-3 dark:border-slate-800 dark:bg-[#111A2E]">
        <h2 className="text-base font-bold text-[#14213D] dark:text-white">
          CoinPulse Momentum Score (0–100)
        </h2>
        <p className="text-sm leading-relaxed text-[#687386] dark:text-slate-300">
          Every asset receives independent Bullish and Bearish Momentum Scores using five transparent factors:
        </p>
        <ul className="list-disc pl-5 text-sm space-y-1 text-[#687386] dark:text-slate-300">
          <li><strong>Price Momentum Magnitude (35%)</strong> — directional percentage move scaled to timeframe duration.</li>
          <li><strong>Momentum Acceleration (20%)</strong> — short-term hourly velocity relative to the 24-hour average trend.</li>
          <li><strong>Volume Expansion (20%)</strong> — Volume-to-Market-Cap turnover ratio and 24-hour volume growth.</li>
          <li><strong>Liquidity Depth (15%)</strong> — logarithmic 24-hour trading volume tier.</li>
          <li><strong>Multi-Timeframe Consistency (10%)</strong> — directional alignment across 5m, 1h, 24h, and 7d intervals.</li>
        </ul>
      </section>

      <section className="rounded-xl border border-[#E5EAF2] bg-white p-6 space-y-3 dark:border-slate-800 dark:bg-[#111A2E]">
        <h2 className="text-base font-bold text-[#14213D] dark:text-white">
          Momentum Acceleration Detector
        </h2>
        <p className="text-sm leading-relaxed text-[#687386] dark:text-slate-300">
          To detect developing upward or downward momentum before a move peaks, CoinPulse compares two equal-length consecutive UTC windows (5m, 10m, 15m, 30m, 1h, 4h, or 24h):
        </p>
        <div className="rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] p-3 font-mono text-xs text-[#14213D] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
          Momentum Acceleration (pp) = Current Window Return (%) − Previous Window Return (%)
        </div>
        <p className="text-sm leading-relaxed text-[#687386] dark:text-slate-300">
          Assets are classified into <strong>Strong Bullish Acceleration</strong>, <strong>Early Bullish Acceleration</strong>, <strong>Strong Bearish Acceleration</strong>, <strong>Early Bearish Acceleration</strong>, <strong>Decelerating</strong>, or <strong>Neutral</strong>. Duplicate or stale snapshots are rejected, and missing historical intervals report <strong>Insufficient history</strong> rather than fabricated values.
        </p>
      </section>

      <section className="rounded-xl border border-[#E5EAF2] bg-white p-6 space-y-3 dark:border-slate-800 dark:bg-[#111A2E]">
        <h2 className="text-base font-bold text-[#14213D] dark:text-white">
          Unusual Volume Detector
        </h2>
        <p className="text-sm leading-relaxed text-[#687386] dark:text-slate-300">
          CoinPulse detects abnormal market participation across equal-duration windows (5m, 10m, 15m, 30m, 1h, 4h, 12h, 24h, and 7d) using historical OHLCV bars or timestamped UTC volume observations, weighting same-time-of-day observations when multi-day data is available:
        </p>
        <div className="rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] p-3 font-mono text-xs text-[#14213D] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 space-y-1">
          <div>Volume Ratio = Current Window Volume / Average Comparable Window Volume</div>
          <div>Volume Increase (%) = ((Current Volume − Average Volume) / Average Volume) × 100</div>
        </div>
        <p className="text-sm leading-relaxed text-[#687386] dark:text-slate-300">
          Default analytical tiers classify activity as Normal (&lt;1.5x), Elevated (1.5x–2x), High (2x–3x), Unusual (3x–5x), or Extreme (&gt;5x), paired with price-volume observations (Bullish Volume Expansion, Bearish Volume Expansion, Positive Volume Divergence, and Weakening Volume). These are analytical research observations, not buy or sell signals.
        </p>
      </section>

      <section className="rounded-xl border border-[#E5EAF2] bg-white p-6 space-y-3 dark:border-slate-800 dark:bg-[#111A2E]">
        <h2 className="text-base font-bold text-[#14213D] dark:text-white">
          Early Momentum Finder
        </h2>
        <p className="text-sm leading-relaxed text-[#687386] dark:text-slate-300">
          Early Momentum Finder is designed to surface developing bullish and bearish setups before major price expansions become stretched. Rather than ranking by raw 24h percentage change, each coin receives separate Early Bullish and Early Bearish Scores (0–100) weighted across six core factors:
        </p>
        <ul className="list-disc pl-5 text-sm space-y-1 text-[#687386] dark:text-slate-300">
          <li><strong>Momentum Acceleration (25 pts)</strong> — consecutive short-term window velocity shift.</li>
          <li><strong>Volume Expansion (25 pts)</strong> — trading volume ratio vs comparable historical baseline.</li>
          <li><strong>Short-Term Price Momentum (20 pts)</strong> — early-stage 5m–1h alignment while dampening over-extended 24h spikes.</li>
          <li><strong>Relative Sector Performance (10 pts)</strong> — coin performance compared against sector peers and the broader market.</li>
          <li><strong>Price Consistency (10 pts)</strong> — directional agreement across 5m, 10m, 15m, 30m, and 1h snapshots, flagging sudden reversals or weakening.</li>
          <li><strong>Liquidity Quality (10 pts)</strong> — trading volume and turnover depth; low-liquidity assets are capped at 48/100.</li>
        </ul>
        <p className="text-sm leading-relaxed text-[#687386] dark:text-slate-300">
          Where verified OHLCV data is available, CoinPulse evaluates short-term moving averages and recent price highs/lows for potential breakouts or breakdowns without ever fabricating missing OHLCV candles. Assets lacking critical history display <strong>Insufficient Data</strong>, and quotes older than 10 minutes carry a stale warning.
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => navigate('early-momentum')}
          className="rounded-lg bg-[#3861FB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2950E8]"
        >
          Open Early Momentum Finder
        </button>
        <button
          onClick={() => navigate('gainers')}
          className="rounded-lg border border-[#E5EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          Open Gainers Scanner
        </button>
        <button
          onClick={() => navigate('markets')}
          className="rounded-lg border border-[#E5EAF2] bg-white px-4 py-2 text-xs font-semibold text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          Explore All Markets
        </button>
      </div>
    </div>
  );
};
