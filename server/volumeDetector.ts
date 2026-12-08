import type {
  CoinCandlePoint,
  UnusualVolumeData,
  VolumeDetectionLevel,
  VolumePatternClassification,
  VolumeThresholds,
  VolumeWindow,
} from '../src/types/market.ts';
import { VOLUME_WINDOWS } from '../src/types/market.ts';
import { storage, type PriceSnapshot } from './storage.ts';

export const DEFAULT_VOLUME_THRESHOLDS: VolumeThresholds = {
  elevatedMin: 1.5,
  highMin: 2.0,
  unusualMin: 3.0,
  extremeMin: 5.0,
};

export function getVolumeWindowMinutes(win: VolumeWindow): number {
  return VOLUME_WINDOWS.find((w) => w.key === win)?.minutes ?? 60;
}

function normalizeThresholds(input?: Partial<VolumeThresholds>): VolumeThresholds {
  const elevatedMin = Math.max(1.05, Number(input?.elevatedMin ?? DEFAULT_VOLUME_THRESHOLDS.elevatedMin));
  const highMin = Math.max(elevatedMin + 0.1, Number(input?.highMin ?? DEFAULT_VOLUME_THRESHOLDS.highMin));
  const unusualMin = Math.max(highMin + 0.1, Number(input?.unusualMin ?? DEFAULT_VOLUME_THRESHOLDS.unusualMin));
  const extremeMin = Math.max(unusualMin + 0.1, Number(input?.extremeMin ?? DEFAULT_VOLUME_THRESHOLDS.extremeMin));
  return { elevatedMin, highMin, unusualMin, extremeMin };
}

function getUtcMinuteOfDay(ms: number): number {
  const d = new Date(ms);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

function circularMinuteDiff(a: number, b: number): number {
  const diff = Math.abs(a - b);
  return Math.min(diff, 1440 - diff);
}

/**
 * Unusual Volume Detector
 *
 * Compares strictly equal-duration comparable window volumes (never compares a 5m
 * window directly against a raw 24h baseline).
 *
 * Formulas:
 *   Volume Ratio = Current Window Volume / Average Comparable Window Volume
 *   Volume Increase (%) = ((Current Window Volume - Average Historical Volume) / Average Historical Volume) * 100
 *
 * Safeguards:
 *   - Excludes missing or zero/stale volume observations.
 *   - Requires >= 2 comparable historical intervals (3+ for short intraday windows)
 *     spaced by at least 40% of the window duration.
 *   - Weights historical observations near the same UTC time-of-day (1.5x) when
 *     multi-day history is available to reduce intraday seasonality.
 *   - Never fabricates historical volume; returns "Insufficient volume history" if unavailable.
 */
export function calculateCoinUnusualVolume(params: {
  coinId: number;
  currentPrice: number;
  currentVolume24h: number;
  currentPriceUtc: string;
  priceChange1h: number | null;
  priceChange24h: number | null;
  priceChange7d: number | null;
  source: PriceSnapshot['data_source'];
  window: VolumeWindow;
  thresholds?: Partial<VolumeThresholds>;
  ohlcvCandles?: CoinCandlePoint[];
}): UnusualVolumeData {
  const {
    coinId,
    currentPrice,
    currentVolume24h,
    currentPriceUtc,
    priceChange1h,
    priceChange24h,
    priceChange7d,
    source,
    window,
    ohlcvCandles,
  } = params;

  const thresholds = normalizeThresholds(params.thresholds);
  const windowMin = getVolumeWindowMinutes(window);
  const windowMs = windowMin * 60_000;
  const parsedNow = Date.parse(currentPriceUtc);
  const nowMs = Number.isFinite(parsedNow) ? parsedNow : Date.now();

  const insufficient = (priceChangePct: number | null): UnusualVolumeData => ({
    window,
    currentWindowVolume: null,
    previousWindowVolume: null,
    averageHistoricalVolume: null,
    volumeRatio: null,
    volumeIncreasePct: null,
    volumeAnomalyScore: null,
    priceChangePct,
    detectionLevel: 'Insufficient volume history',
    patternClassification: 'Insufficient volume history',
    priceVolumeObservation: 'Insufficient volume history',
    sampleCount: 0,
    sameTimeOfDayUsed: false,
    dataSourceType: 'insufficient',
    status: 'insufficient_history',
  });

  if (currentVolume24h <= 0 || currentPrice <= 0) {
    return insufficient(null);
  }

  // Compute equal-duration price % change for the selected window
  const priceToleranceMs = Math.min(12 * 3600_000, Math.max(90_000, windowMs * 0.3));
  const priceSnap = storage.findClosestSnapshot(source, coinId, nowMs - windowMs, priceToleranceMs);
  let priceChangePct: number | null = null;
  if (priceSnap && priceSnap.price_usd > 0) {
    priceChangePct = Number((((currentPrice - priceSnap.price_usd) / priceSnap.price_usd) * 100).toFixed(2));
  } else if (window === '1h' && priceChange1h !== null) {
    priceChangePct = Number(priceChange1h.toFixed(2));
  } else if (window === '24h' && priceChange24h !== null) {
    priceChangePct = Number(priceChange24h.toFixed(2));
  } else if (window === '7d' && priceChange7d !== null) {
    priceChangePct = Number(priceChange7d.toFixed(2));
  }

  let currentWindowVolume: number | null = null;
  let previousWindowVolume: number | null = null;
  let averageHistoricalVolume: number | null = null;
  let sampleVolumes: number[] = [];
  let sameTimeOfDayUsed = false;
  let dataSourceType: 'ohlcv' | 'snapshots' | 'insufficient' = 'insufficient';

  // Path A: Use historical OHLCV bars when explicitly available for >= 1h windows
  if (ohlcvCandles && ohlcvCandles.length >= 6 && (window === '1h' || window === '4h' || window === '12h' || window === '24h' || window === '7d')) {
    const validBars = ohlcvCandles.filter((b) => Number.isFinite(b.volume) && b.volume > 0);
    if (validBars.length >= 4) {
      const barsPerWindow =
        window === '1h' ? 1 : window === '4h' ? 4 : window === '12h' ? 12 : window === '24h' ? 1 : 7;
      const buckets: Array<{ vol: number; tsMs: number }> = [];
      for (let i = validBars.length; i >= barsPerWindow; i -= barsPerWindow) {
        const slice = validBars.slice(i - barsPerWindow, i);
        const vol = slice.reduce((acc, b) => acc + b.volume, 0);
        const tsMs = Date.parse(slice[slice.length - 1].timestamp);
        if (vol > 0) buckets.push({ vol, tsMs: Number.isFinite(tsMs) ? tsMs : nowMs });
      }
      if (buckets.length >= 4) {
        currentWindowVolume = buckets[0].vol;
        previousWindowVolume = buckets[1].vol;
        const histBuckets = buckets.slice(1);
        const curTod = getUtcMinuteOfDay(nowMs);
        let weightSum = 0;
        let weightedVol = 0;
        for (const hb of histBuckets) {
          const isSameTod = circularMinuteDiff(getUtcMinuteOfDay(hb.tsMs), curTod) <= 90 && (nowMs - hb.tsMs) >= 20 * 3600_000;
          if (isSameTod) sameTimeOfDayUsed = true;
          const w = isSameTod ? 1.5 : 1.0;
          weightedVol += hb.vol * w;
          weightSum += w;
        }
        averageHistoricalVolume = weightSum > 0 ? weightedVol / weightSum : null;
        sampleVolumes = histBuckets.map((b) => b.vol);
        dataSourceType = 'ohlcv';
      }
    }
  }

  // Path B: Timestamped volume observations from stored UTC snapshots
  if (dataSourceType === 'insufficient') {
    const scaleFactor = windowMin / 1440; // Strictly equal-duration scaling (W vs W)
    const lookbackCounts = windowMin <= 720 ? 12 : windowMin === 1440 ? 7 : 4;
    const sampleToleranceMs = Math.min(12 * 3600_000, Math.max(90_000, windowMs * 0.32));
    const minSepMs = windowMs * 0.4;

    const picked = new Map<string, PriceSnapshot>();
    const sampleCandidates: PriceSnapshot[] = [];

    for (let k = 1; k <= lookbackCounts; k++) {
      const targetMs = nowMs - k * windowMs;
      const snap = storage.findClosestSnapshot(source, coinId, targetMs, sampleToleranceMs);
      if (snap && snap.volume_24h > 0 && !picked.has(snap.id)) {
        const lastAdded = sampleCandidates[sampleCandidates.length - 1];
        if (!lastAdded || Math.abs(lastAdded.timestamp_ms - snap.timestamp_ms) >= minSepMs) {
          picked.set(snap.id, snap);
          sampleCandidates.push(snap);
        }
      }
    }

    // Also include prior-day same-time-of-day observations (e.g. -24h, -48h) for intraday seasonality
    if (windowMin < 1440) {
      for (const daysAgo of [1, 2, 3]) {
        const todTargetMs = nowMs - daysAgo * 24 * 3600_000;
        const todSnap = storage.findClosestSnapshot(source, coinId, todTargetMs, 60 * 60_000);
        if (todSnap && todSnap.volume_24h > 0 && !picked.has(todSnap.id)) {
          picked.set(todSnap.id, todSnap);
          sampleCandidates.push(todSnap);
          sameTimeOfDayUsed = true;
        }
      }
    }

    const minRequiredSamples = windowMin <= 720 ? 3 : 2;
    if (sampleCandidates.length < minRequiredSamples) {
      return insufficient(priceChangePct);
    }

    currentWindowVolume = currentVolume24h * scaleFactor;
    previousWindowVolume = sampleCandidates[0].volume_24h * scaleFactor;

    const curTod = getUtcMinuteOfDay(nowMs);
    let weightedSum = 0;
    let totalWeight = 0;
    sampleVolumes = [];

    for (const s of sampleCandidates) {
      const wVol = s.volume_24h * scaleFactor;
      sampleVolumes.push(wVol);
      const isSameTod =
        windowMin < 1440 &&
        nowMs - s.timestamp_ms >= 20 * 3600_000 &&
        circularMinuteDiff(getUtcMinuteOfDay(s.timestamp_ms), curTod) <= 90;
      if (isSameTod) sameTimeOfDayUsed = true;
      const weight = isSameTod ? 1.5 : 1.0;
      weightedSum += wVol * weight;
      totalWeight += weight;
    }

    averageHistoricalVolume = totalWeight > 0 ? weightedSum / totalWeight : null;
    dataSourceType = 'snapshots';
  }

  if (
    currentWindowVolume === null ||
    averageHistoricalVolume === null ||
    averageHistoricalVolume <= 0
  ) {
    return insufficient(priceChangePct);
  }

  const rawRatio = currentWindowVolume / averageHistoricalVolume;
  const volumeRatio = Number(rawRatio.toFixed(2));
  const volumeIncreasePct = Number((((currentWindowVolume - averageHistoricalVolume) / averageHistoricalVolume) * 100).toFixed(2));

  // Statistical z-score component + ratio magnitude -> 0-100 Volume Anomaly Score
  const mean = sampleVolumes.reduce((a, b) => a + b, 0) / sampleVolumes.length;
  const variance =
    sampleVolumes.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / Math.max(1, sampleVolumes.length);
  const stdDev = Math.sqrt(variance);
  const zScore = stdDev > 0 ? (currentWindowVolume - mean) / stdDev : 0;

  let anomalyScore = 0;
  if (rawRatio <= 1) {
    // Below-baseline volume contraction still scores modestly if sharply contracted
    anomalyScore = Math.max(0, Math.min(35, Math.round((1 - rawRatio) * 45)));
  } else {
    const ratioComponent = Math.min(72, Math.round(((rawRatio - 1) / (thresholds.extremeMin - 1)) * 68));
    const zComponent = Math.min(28, Math.max(0, Math.round(zScore * 7)));
    anomalyScore = Math.min(100, Math.max(10, ratioComponent + zComponent));
  }

  // Detection Levels (configurable analytical thresholds)
  let detectionLevel: VolumeDetectionLevel = 'Normal Volume';
  if (volumeRatio >= thresholds.extremeMin) {
    detectionLevel = 'Extreme Volume';
  } else if (volumeRatio >= thresholds.unusualMin) {
    detectionLevel = 'Unusual Volume';
  } else if (volumeRatio >= thresholds.highMin) {
    detectionLevel = 'High Volume';
  } else if (volumeRatio >= thresholds.elevatedMin) {
    detectionLevel = 'Elevated Volume';
  }

  // Price & Volume Combination Classifications + Research Observations
  let patternClassification: VolumePatternClassification = 'Balanced Participation';
  let priceVolumeObservation = 'Normal participation aligned with historical baseline';

  if (priceChangePct === null) {
    if (volumeRatio >= thresholds.elevatedMin) {
      priceVolumeObservation = `Elevated participation (${volumeRatio.toFixed(2)}x baseline); price window history incomplete`;
    } else if (volumeRatio < 0.85) {
      priceVolumeObservation = `Below-baseline participation (${volumeRatio.toFixed(2)}x baseline); price window history incomplete`;
    }
  } else {
    const p = priceChangePct;
    if (p >= 0.4 && volumeRatio >= thresholds.elevatedMin) {
      patternClassification = 'Bullish Volume Expansion';
      priceVolumeObservation = 'Positive momentum confirmation (price rising + volume rising)';
    } else if (p <= -0.4 && volumeRatio >= thresholds.elevatedMin) {
      patternClassification = 'Bearish Volume Expansion';
      priceVolumeObservation = 'Negative momentum confirmation (price falling + volume rising)';
    } else if (p > -3.0 && p < 0.4 && volumeRatio >= 1.3) {
      patternClassification = 'Positive Volume Divergence';
      priceVolumeObservation = 'Potential early market activity (sideways/soft price + volume increasing)';
    } else if (Math.abs(p) >= 0.4 && volumeRatio < 0.85) {
      patternClassification = 'Weakening Volume';
      priceVolumeObservation =
        p > 0
          ? 'Potentially weakening upward participation (price rising + volume falling)'
          : 'Potentially weakening downward participation (price falling + volume falling)';
    } else if (p >= 0.4 && volumeRatio >= 1.1) {
      patternClassification = 'Balanced Participation';
      priceVolumeObservation = 'Modest positive participation (price rising + volume firm)';
    } else if (p <= -0.4 && volumeRatio >= 1.1) {
      patternClassification = 'Balanced Participation';
      priceVolumeObservation = 'Modest negative participation (price falling + volume firm)';
    } else if (volumeRatio < 0.85) {
      patternClassification = 'Weakening Volume';
      priceVolumeObservation = 'Muted volume contraction during range-bound trade';
    }
  }

  return {
    window,
    currentWindowVolume,
    previousWindowVolume,
    averageHistoricalVolume,
    volumeRatio,
    volumeIncreasePct,
    volumeAnomalyScore: anomalyScore,
    priceChangePct,
    detectionLevel,
    patternClassification,
    priceVolumeObservation,
    sampleCount: sampleCandidatesLengthFallback(sampleVolumes),
    sameTimeOfDayUsed,
    dataSourceType,
    status: 'valid',
  };
}

function sampleCandidatesLengthFallback(samples: number[]): number {
  return samples.length;
}
