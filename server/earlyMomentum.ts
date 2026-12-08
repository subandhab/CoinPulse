import type {
  AccelerationData,
  CoinCandlePoint,
  EarlyMomentumBreakdown,
  EarlyMomentumClassification,
  EarlyMomentumData,
  EarlyMomentumPriceStructure,
  LiquidityStatus,
  UnusualVolumeData,
} from '../src/types/market.ts';
import { calculateCoinAcceleration } from './acceleration.ts';
import { storage, type PriceSnapshot } from './storage.ts';
import { calculateCoinUnusualVolume } from './volumeDetector.ts';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getShortChange(
  source: PriceSnapshot['data_source'],
  coinId: number,
  currentPrice: number,
  nowMs: number,
  minutes: number,
  fallback1h: number | null
): number | null {
  const winMs = minutes * 60_000;
  const tolMs = Math.max(90_000, winMs * 0.32);
  const snap = storage.findClosestSnapshot(source, coinId, nowMs - winMs, tolMs);
  if (snap && snap.price_usd > 0 && currentPrice > 0) {
    return Number((((currentPrice - snap.price_usd) / snap.price_usd) * 100).toFixed(2));
  }
  if (minutes === 60 && fallback1h !== null) {
    return Number(fallback1h.toFixed(2));
  }
  return null;
}

function analyzePriceStructure(
  currentPrice: number,
  candles?: CoinCandlePoint[]
): EarlyMomentumPriceStructure {
  if (!candles || candles.length < 8 || currentPrice <= 0) {
    return {
      status: 'unavailable',
      smaShort: null,
      smaLong: null,
      recentHigh: null,
      recentLow: null,
      structureLabel: 'OHLCV Unavailable',
    };
  }
  const valid = candles.filter((c) => Number.isFinite(c.close) && c.close > 0);
  if (valid.length < 8) {
    return {
      status: 'unavailable',
      smaShort: null,
      smaLong: null,
      recentHigh: null,
      recentLow: null,
      structureLabel: 'OHLCV Unavailable',
    };
  }

  const shortSlice = valid.slice(-5);
  const longSlice = valid.slice(-14);
  const priorSlice = valid.slice(0, -1).slice(-12);

  const smaShort = shortSlice.reduce((a, b) => a + b.close, 0) / shortSlice.length;
  const smaLong = longSlice.reduce((a, b) => a + b.close, 0) / longSlice.length;
  const recentHigh = Math.max(...priorSlice.map((c) => c.high || c.close));
  const recentLow = Math.min(...priorSlice.map((c) => c.low || c.close));

  let structureLabel: EarlyMomentumPriceStructure['structureLabel'] = 'Consolidating';
  if (currentPrice >= recentHigh * 0.998 && smaShort >= smaLong) {
    structureLabel = 'Potential Breakout';
  } else if (currentPrice <= recentLow * 1.002 && smaShort <= smaLong) {
    structureLabel = 'Potential Breakdown';
  } else if (currentPrice > smaShort && smaShort > smaLong) {
    structureLabel = 'Above Short MA';
  } else if (currentPrice < smaShort && smaShort < smaLong) {
    structureLabel = 'Below Short MA';
  }

  return {
    status: 'ohlcv_verified',
    smaShort,
    smaLong,
    recentHigh,
    recentLow,
    structureLabel,
  };
}

/**
 * Early Momentum Finder Scoring Engine
 *
 * Weights (100 points total):
 *   1. Momentum acceleration:    25 points
 *   2. Volume expansion:         25 points
 *   3. Short-term price momentum: 20 points (early-stage tuned; dampens over-extended moves)
 *   4. Relative sector performance: 10 points
 *   5. Price consistency:        10 points
 *   6. Liquidity quality:        10 points
 *
 * Data Integrity:
 *   - Never invents missing short-term changes, volume ratios, or OHLCV breakouts.
 *   - Returns `insufficient_data` with null scores if critical inputs are missing.
 *   - Flags quotes older than 10 minutes as stale.
 */
export function calculateEarlyMomentum(params: {
  coinId: number;
  symbol: string;
  sector: string;
  currentPrice: number;
  marketCap: number;
  volume24h: number;
  numMarketPairs: number | null;
  lastUpdated: string;
  percentChange1h: number | null;
  percentChange24h: number | null;
  percentChange7d: number | null;
  source: PriceSnapshot['data_source'];
  timeframe: '5m' | '10m' | '15m' | '30m' | '1h';
  sectorAvgChange1h: number;
  marketAvgChange1h: number;
  precomputedAccel?: AccelerationData;
  precomputedVolume?: UnusualVolumeData;
  ohlcvCandles?: CoinCandlePoint[];
}): EarlyMomentumData {
  const {
    coinId,
    sector,
    currentPrice,
    marketCap,
    volume24h,
    numMarketPairs,
    lastUpdated,
    percentChange1h,
    percentChange24h,
    percentChange7d,
    source,
    timeframe,
    sectorAvgChange1h,
    marketAvgChange1h,
    ohlcvCandles,
  } = params;

  const parsedNow = Date.parse(lastUpdated);
  const nowMs = Number.isFinite(parsedNow) ? parsedNow : Date.now();
  const ageMs = Date.now() - nowMs;
  const isStaleData = ageMs > 10 * 60_000;
  const staleNote = isStaleData
    ? `Quote timestamp is ${Math.round(ageMs / 60_000)}m old`
    : null;

  // A. Short-term price momentum across 5m, 10m, 15m, 30m, 1h
  const change5m = getShortChange(source, coinId, currentPrice, nowMs, 5, percentChange1h);
  const change10m = getShortChange(source, coinId, currentPrice, nowMs, 10, percentChange1h);
  const change15m = getShortChange(source, coinId, currentPrice, nowMs, 15, percentChange1h);
  const change30m = getShortChange(source, coinId, currentPrice, nowMs, 30, percentChange1h);
  const change1h =
    getShortChange(source, coinId, currentPrice, nowMs, 60, percentChange1h) ??
    (percentChange1h !== null ? Number(percentChange1h.toFixed(2)) : null);

  // B. Momentum acceleration
  const accel =
    params.precomputedAccel && params.precomputedAccel.window === timeframe
      ? params.precomputedAccel
      : calculateCoinAcceleration({
          coinId,
          currentPrice,
          currentPriceUtc: lastUpdated,
          source,
          window: timeframe,
          strongThresholdPp: 0.4,
        });

  // C. Volume expansion
  const uv =
    params.precomputedVolume && params.precomputedVolume.window === timeframe
      ? params.precomputedVolume
      : calculateCoinUnusualVolume({
          coinId,
          currentPrice,
          currentVolume24h: volume24h,
          currentPriceUtc: lastUpdated,
          priceChange1h: percentChange1h,
          priceChange24h: percentChange24h,
          priceChange7d: percentChange7d,
          source,
          window: timeframe,
          ohlcvCandles,
        });

  // E. Relative performance (coin 1h vs sector 1h avg & market 1h avg)
  const effectiveShort =
    timeframe === '5m'
      ? change5m
      : timeframe === '10m'
      ? change10m
      : timeframe === '15m'
      ? change15m
      : timeframe === '30m'
      ? change30m
      : change1h;

  const relAnchor = change1h ?? effectiveShort;
  const relativeSectorPct =
    relAnchor !== null ? Number((relAnchor - sectorAvgChange1h).toFixed(2)) : null;
  const relativeMarketPct =
    relAnchor !== null ? Number((relAnchor - marketAvgChange1h).toFixed(2)) : null;

  // F. Liquidity classification
  const volMcapRatio = marketCap > 0 ? volume24h / marketCap : 0;
  let liquidityStatus: LiquidityStatus = 'Low Liquidity';
  if (volume24h >= 10_000_000 && volMcapRatio >= 0.02 && (numMarketPairs === null || numMarketPairs >= 15)) {
    liquidityStatus = 'High Liquidity';
  } else if (volume24h >= 500_000 && volMcapRatio >= 0.005) {
    liquidityStatus = 'Adequate Liquidity';
  }

  // G. Price structure (OHLCV only when available)
  const priceStructure = analyzePriceStructure(currentPrice, ohlcvCandles);

  const emptyBreakdown: EarlyMomentumBreakdown = {
    accelerationPts: 0,
    volumeExpansionPts: 0,
    shortTermMomentumPts: 0,
    relativeSectorPts: 0,
    consistencyPts: 0,
    liquidityPts: 0,
  };

  // Critical input check: avoid assigning misleading scores when critical history is absent
  const hasShortPrice = [change5m, change15m, change1h].filter((v) => v !== null).length >= 2;
  const hasAccel = accel.status === 'valid' && accel.accelerationPp !== null;
  const hasVolume = uv.status === 'valid' && uv.volumeRatio !== null;

  if (!hasShortPrice || !hasAccel || !hasVolume || currentPrice <= 0) {
    const missingList: string[] = [];
    if (!hasShortPrice) missingList.push('short-term price snapshots');
    if (!hasAccel) missingList.push('consecutive acceleration windows');
    if (!hasVolume) missingList.push('historical volume baseline');

    return {
      earlyBullishScore: null,
      earlyBearishScore: null,
      classification: 'Insufficient Data',
      dominantDirection: 'Insufficient Data',
      change5m,
      change10m,
      change15m,
      change30m,
      change1h,
      accelerationPp: accel.accelerationPp,
      volumeRatio: uv.volumeRatio,
      relativeSectorPct,
      relativeMarketPct,
      consistencyLabel: 'Insufficient',
      liquidityStatus,
      bullishBreakdown: emptyBreakdown,
      bearishBreakdown: emptyBreakdown,
      priceStructure,
      detectionReasons: [
        `Insufficient historical observations for ${missingList.join(', ')}. CoinPulse does not assign synthetic early momentum scores.`,
      ],
      isStaleData,
      staleNote,
      detectedAtUtc: new Date(nowMs).toISOString(),
      status: 'insufficient_data',
    };
  }

  const accPp = accel.accelerationPp!;
  const volRatio = uv.volumeRatio!;

  // 1. Momentum Acceleration (0-25 pts)
  // Rewards strong acceleration AND positive/negative current window alignment
  const bullAccPts =
    accPp > 0
      ? clamp(Math.round((accPp / 2.2) * 20 + ((accel.currentReturnPct ?? 0) > 0 ? 5 : 1)), 0, 25)
      : 0;
  const bearAccPts =
    accPp < 0
      ? clamp(Math.round((Math.abs(accPp) / 2.2) * 20 + ((accel.currentReturnPct ?? 0) < 0 ? 5 : 1)), 0, 25)
      : 0;

  // 2. Volume Expansion (0-25 pts)
  // Volume expansion scores up to 25 pts when ratio >= 4.0x; directionally gated slightly by price move
  const rawVolPts =
    volRatio >= 1.0
      ? clamp(Math.round(((volRatio - 1.0) / 3.2) * 25), 0, 25)
      : 0;
  const bullVolPts =
    (effectiveShort ?? 0) >= -0.35 ? rawVolPts : Math.round(rawVolPts * 0.25);
  const bearVolPts =
    (effectiveShort ?? 0) <= 0.35 ? rawVolPts : Math.round(rawVolPts * 0.25);

  // 3. Short-term Price Momentum (0-20 pts) — EARLY STAGE PRIORITY!
  // Sweet spot is +0.4% to +4.5% (or -0.4% to -4.5%); penalize already-exhausted >10% spikes without acceleration
  const stMove = effectiveShort ?? change15m ?? change1h ?? 0;
  const abs24 = Math.abs(percentChange24h ?? 0);
  const exhaustedPenalty = abs24 > 14 ? 0.65 : abs24 > 9 ? 0.85 : 1.0;

  let bullMomPts = 0;
  if (stMove > 0) {
    if (stMove <= 5.0) {
      bullMomPts = clamp(Math.round((stMove / 3.0) * 20 * exhaustedPenalty), 2, 20);
    } else {
      // Already extended short-term move receives diminishing early-stage score
      bullMomPts = clamp(Math.round((20 - (stMove - 5.0) * 1.6) * exhaustedPenalty), 4, 18);
    }
  }

  let bearMomPts = 0;
  if (stMove < 0) {
    const drop = Math.abs(stMove);
    if (drop <= 5.0) {
      bearMomPts = clamp(Math.round((drop / 3.0) * 20 * exhaustedPenalty), 2, 20);
    } else {
      bearMomPts = clamp(Math.round((20 - (drop - 5.0) * 1.6) * exhaustedPenalty), 4, 18);
    }
  }

  // 4. Relative Sector Performance (0-10 pts)
  const relSec = relativeSectorPct ?? 0;
  const bullRelPts = relSec > 0 ? clamp(Math.round((relSec / 2.5) * 10), 1, 10) : 0;
  const bearRelPts = relSec < 0 ? clamp(Math.round((Math.abs(relSec) / 2.5) * 10), 1, 10) : 0;

  // 5. Price Consistency (0-10 pts)
  const windows = [change5m, change10m, change15m, change30m, change1h].filter(
    (v): v is number => v !== null
  );
  const posCount = windows.filter((v) => v > 0.08).length;
  const negCount = windows.filter((v) => v < -0.08).length;
  const totalWin = Math.max(1, windows.length);

  const bullConsPts = Math.round((posCount / totalWin) * 10);
  const bearConsPts = Math.round((negCount / totalWin) * 10);

  // Detect sudden reversals or weakening
  const hasReversal =
    (change5m !== null && change1h !== null && Math.sign(change5m) !== Math.sign(change1h) && Math.abs(change5m) > 0.4 && Math.abs(change1h) > 0.8);
  const isWeakening =
    (Math.abs(change1h ?? 0) >= 1.0 && volRatio < 0.85) ||
    ((change1h ?? 0) > 1.2 && accPp < -0.4) ||
    ((change1h ?? 0) < -1.2 && accPp > 0.4);

  let consistencyLabel: EarlyMomentumData['consistencyLabel'] = 'Mixed / Reversal';
  if (isWeakening) consistencyLabel = 'Weakening';
  else if (posCount >= totalWin - 1 && posCount >= 3) consistencyLabel = 'Consistent Bullish';
  else if (negCount >= totalWin - 1 && negCount >= 3) consistencyLabel = 'Consistent Bearish';
  else if (!hasReversal && posCount > negCount) consistencyLabel = 'Consistent Bullish';
  else if (!hasReversal && negCount > posCount) consistencyLabel = 'Consistent Bearish';

  // 6. Liquidity Quality (0-10 pts)
  let liquidityPts = 2;
  if (liquidityStatus === 'High Liquidity') liquidityPts = 10;
  else if (liquidityStatus === 'Adequate Liquidity') liquidityPts = 7;
  else if (volume24h >= 150_000) liquidityPts = 4;

  // Optional OHLCV price structure confirmation bonus (capped at 100 total)
  const bullStructBonus =
    priceStructure.structureLabel === 'Potential Breakout' ? 5 : priceStructure.structureLabel === 'Above Short MA' ? 2 : 0;
  const bearStructBonus =
    priceStructure.structureLabel === 'Potential Breakdown' ? 5 : priceStructure.structureLabel === 'Below Short MA' ? 2 : 0;

  const bullishBreakdown: EarlyMomentumBreakdown = {
    accelerationPts: bullAccPts,
    volumeExpansionPts: bullVolPts,
    shortTermMomentumPts: bullMomPts,
    relativeSectorPts: bullRelPts,
    consistencyPts: bullConsPts,
    liquidityPts,
  };

  const bearishBreakdown: EarlyMomentumBreakdown = {
    accelerationPts: bearAccPts,
    volumeExpansionPts: bearVolPts,
    shortTermMomentumPts: bearMomPts,
    relativeSectorPts: bearRelPts,
    consistencyPts: bearConsPts,
    liquidityPts,
  };

  // Low liquidity assets are capped at 48 so illiquid spikes never top early momentum rankings
  const liquidityCap = liquidityStatus === 'Low Liquidity' ? 48 : 100;

  const earlyBullishScore = clamp(
    bullAccPts + bullVolPts + bullMomPts + bullRelPts + bullConsPts + liquidityPts + bullStructBonus,
    0,
    liquidityCap
  );

  const earlyBearishScore = clamp(
    bearAccPts + bearVolPts + bearMomPts + bearRelPts + bearConsPts + liquidityPts + bearStructBonus,
    0,
    liquidityCap
  );

  // Determine Classification (Section 4)
  let classification: EarlyMomentumClassification = 'Neutral';
  let dominantDirection: EarlyMomentumData['dominantDirection'] = 'Neutral';

  if (isWeakening && earlyBullishScore < 58 && earlyBearishScore < 58) {
    classification = 'Momentum Weakening';
    dominantDirection = (change1h ?? 0) >= 0 ? 'Bullish' : 'Bearish';
  } else if (earlyBullishScore >= earlyBearishScore) {
    if (earlyBullishScore >= 72 && accPp > 0 && volRatio >= 1.5) {
      classification = 'Strong Developing Bullish Momentum';
      dominantDirection = 'Bullish';
    } else if (earlyBullishScore >= 50 && (accPp > 0 || bullVolPts >= 10)) {
      classification = 'Emerging Bullish Momentum';
      dominantDirection = 'Bullish';
    } else if (isWeakening) {
      classification = 'Momentum Weakening';
    }
  } else {
    if (earlyBearishScore >= 72 && accPp < 0 && volRatio >= 1.5) {
      classification = 'Strong Developing Bearish Momentum';
      dominantDirection = 'Bearish';
    } else if (earlyBearishScore >= 50 && (accPp < 0 || bearVolPts >= 10)) {
      classification = 'Emerging Bearish Momentum';
      dominantDirection = 'Bearish';
    } else if (isWeakening) {
      classification = 'Momentum Weakening';
    }
  }

  // Build explainable detection reasons (Section 10)
  const detectionReasons: string[] = [];
  if (dominantDirection === 'Bullish' || earlyBullishScore >= earlyBearishScore) {
    if (accPp > 0) {
      detectionReasons.push(
        `${timeframe} bullish acceleration of +${accPp.toFixed(2)} pp (current window outpacing prior window)`
      );
    }
    if (volRatio >= 1.5) {
      detectionReasons.push(
        `Trading volume ${volRatio.toFixed(2)}x above comparable ${timeframe} historical baseline`
      );
    }
    if (relSec > 0) {
      detectionReasons.push(
        `Outperforming ${sector} sector peers by +${relSec.toFixed(2)}% over 1h`
      );
    }
    if (consistencyLabel === 'Consistent Bullish') {
      detectionReasons.push('Aligned upward progression across short-term 5m–1h windows');
    }
  } else {
    if (accPp < 0) {
      detectionReasons.push(
        `${timeframe} bearish acceleration of ${accPp.toFixed(2)} pp (downward velocity intensifying)`
      );
    }
    if (volRatio >= 1.5) {
      detectionReasons.push(
        `Sell-side/active volume ${volRatio.toFixed(2)}x above comparable ${timeframe} baseline`
      );
    }
    if (relSec < 0) {
      detectionReasons.push(
        `Underperforming ${sector} sector peers by ${relSec.toFixed(2)}% over 1h`
      );
    }
    if (consistencyLabel === 'Consistent Bearish') {
      detectionReasons.push('Aligned downward progression across short-term 5m–1h windows');
    }
  }

  if (priceStructure.status === 'ohlcv_verified') {
    detectionReasons.push(`OHLCV price structure: ${priceStructure.structureLabel}`);
  }
  if (isWeakening) {
    detectionReasons.push('Prior move showing volume contraction or momentum deceleration');
  }
  if (detectionReasons.length === 0) {
    detectionReasons.push('Balanced short-term price and volume alignment within historical norms');
  }

  return {
    earlyBullishScore,
    earlyBearishScore,
    classification,
    dominantDirection,
    change5m,
    change10m,
    change15m,
    change30m,
    change1h,
    accelerationPp: accel.accelerationPp,
    volumeRatio: uv.volumeRatio,
    relativeSectorPct,
    relativeMarketPct,
    consistencyLabel,
    liquidityStatus,
    bullishBreakdown,
    bearishBreakdown,
    priceStructure,
    detectionReasons,
    isStaleData,
    staleNote,
    detectedAtUtc: new Date(nowMs).toISOString(),
    status: 'valid',
  };
}
