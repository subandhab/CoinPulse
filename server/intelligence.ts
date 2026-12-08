import type {
  AccelerationData,
  CoinPulseIntelligenceClassification,
  CoinPulseIntelligenceData,
  DataQualityStatus,
  EarlyMomentumData,
  LiquidityStatus,
  MomentumLabel,
  UnusualVolumeData,
} from '../src/types/market.ts';

export interface IntelligenceInput {
  priceChangePct: number | null;
  bullishScore: number | null;
  bearishScore: number | null;
  momentumStatus: MomentumLabel;
  acceleration: AccelerationData;
  unusualVolume: UnusualVolumeData;
  earlyMomentum?: EarlyMomentumData;
  volumeMarketCapRatio: number;
  volume24h: number;
  marketCap: number;
  dataMode: 'live' | 'cached' | 'stale';
  source: 'coinmarketcap';
  timeframe: string;
  lastUpdatedUtc: string;
  nowMs?: number;
}

const STALE_THRESHOLD_MS = 10 * 60_000;

export function formatDataSourceLabel(
  _source: 'coinmarketcap'
): 'CoinPulse Market Engine' {
  return 'CoinPulse Market Engine';
}

export function deriveLiquidityStatus(
  marketCap: number,
  volume24h: number,
  volumeMarketCapRatio: number
): LiquidityStatus {
  if (volume24h >= 5_000_000 && volumeMarketCapRatio >= 0.03 && marketCap >= 100_000_000) {
    return 'High Liquidity';
  }
  if (volume24h >= 500_000 && volumeMarketCapRatio >= 0.005) {
    return 'Adequate Liquidity';
  }
  return 'Low Liquidity';
}

export function calculateCoinPulseIntelligence(
  input: IntelligenceInput
): CoinPulseIntelligenceData {
  const nowMs = input.nowMs ?? Date.now();
  const updatedMs = Date.parse(input.lastUpdatedUtc);
  const ageMs = Number.isFinite(updatedMs) ? Math.max(0, nowMs - updatedMs) : Infinity;

  const isQuoteStale =
    input.dataMode === 'stale' ||
    Boolean(input.earlyMomentum?.isStaleData) ||
    !Number.isFinite(updatedMs) ||
    ageMs > STALE_THRESHOLD_MS;

  let staleNote: string | null = input.earlyMomentum?.staleNote ?? null;
  if (!staleNote && isQuoteStale) {
    if (input.dataMode === 'stale') {
      staleNote = 'Serving stale cached market response after upstream delay';
    } else if (!Number.isFinite(updatedMs)) {
      staleNote = 'Quote timestamp missing or invalid';
    } else {
      staleNote = `Quote age ${Math.round(ageMs / 60_000)}m exceeds 10m freshness threshold`;
    }
  }

  let dataFreshness: CoinPulseIntelligenceData['dataFreshness'];
  if (isQuoteStale) {
    dataFreshness = 'Stale';
  } else if (input.dataMode === 'cached') {
    dataFreshness = 'Cached';
  } else {
    dataFreshness = 'Live';
  }

  const hasValidAccel =
    input.acceleration.status === 'valid' && input.acceleration.accelerationPp !== null;
  const hasValidVol =
    input.unusualVolume.status === 'valid' && input.unusualVolume.volumeRatio !== null;
  const hasValidEarly =
    Boolean(input.earlyMomentum) && input.earlyMomentum!.status === 'valid';

  const dataQualityStatus: DataQualityStatus =
    !hasValidAccel && !hasValidVol && !hasValidEarly && input.bullishScore === null
      ? 'Insufficient Data'
      : dataFreshness;

  const em = input.earlyMomentum;
  const liquidityStatus =
    em?.liquidityStatus ??
    deriveLiquidityStatus(input.marketCap, input.volume24h, input.volumeMarketCapRatio);

  // Determine momentum direction cleanly from quantitative inputs
  let momentumDirection: 'Bullish' | 'Bearish' | 'Neutral' = 'Neutral';
  const bullScore = input.bullishScore;
  const bearScore = input.bearishScore;
  const pct = input.priceChangePct;

  if (bullScore !== null && bearScore !== null) {
    if (bullScore >= 56 && bullScore > bearScore + 4) {
      momentumDirection = 'Bullish';
    } else if (bearScore >= 56 && bearScore > bullScore + 4) {
      momentumDirection = 'Bearish';
    }
  }
  if (momentumDirection === 'Neutral' && em && em.status === 'valid') {
    if (em.dominantDirection === 'Bullish' && (em.earlyBullishScore ?? 0) >= 55) {
      momentumDirection = 'Bullish';
    } else if (em.dominantDirection === 'Bearish' && (em.earlyBearishScore ?? 0) >= 55) {
      momentumDirection = 'Bearish';
    }
  }
  if (momentumDirection === 'Neutral' && pct !== null) {
    if (pct >= 1.25) momentumDirection = 'Bullish';
    else if (pct <= -1.25) momentumDirection = 'Bearish';
  }

  const volRatio = hasValidVol ? input.unusualVolume.volumeRatio! : null;
  const accelPp = hasValidAccel ? input.acceleration.accelerationPp! : null;
  const earlyBull = em?.earlyBullishScore ?? null;
  const earlyBear = em?.earlyBearishScore ?? null;
  const earlyScore =
    earlyBull !== null && earlyBear !== null
      ? momentumDirection === 'Bearish'
        ? earlyBear
        : momentumDirection === 'Bullish'
        ? earlyBull
        : Math.max(earlyBull, earlyBear)
      : earlyBull ?? earlyBear ?? null;

  const directionalMovePct =
    pct ??
    (em?.change15m !== null && em?.change15m !== undefined
      ? em.change15m
      : em?.change1h ?? null);

  // Strict combined classification gating: only assign when underlying conditions are genuinely satisfied
  let classification: CoinPulseIntelligenceClassification = 'Neutral';

  const isHighOrAboveVolume =
    hasValidVol &&
    volRatio !== null &&
    volRatio >= 2.0 &&
    (input.unusualVolume.detectionLevel === 'High Volume' ||
      input.unusualVolume.detectionLevel === 'Unusual Volume' ||
      input.unusualVolume.detectionLevel === 'Extreme Volume');

  const isVolumeExpanding =
    hasValidVol &&
    volRatio !== null &&
    volRatio >= 1.5;

  const isBullishAccel =
    hasValidAccel &&
    accelPp !== null &&
    accelPp > 0 &&
    (input.acceleration.category === 'Strong Bullish Acceleration' ||
      input.acceleration.category === 'Early Bullish Acceleration');

  const isBearishAccel =
    hasValidAccel &&
    accelPp !== null &&
    accelPp < 0 &&
    (input.acceleration.category === 'Strong Bearish Acceleration' ||
      input.acceleration.category === 'Early Bearish Acceleration');

  const isEmergingBullish =
    hasValidEarly &&
    earlyBull !== null &&
    earlyBull >= 55 &&
    (em!.classification === 'Strong Developing Bullish Momentum' ||
      em!.classification === 'Emerging Bullish Momentum');

  const isEmergingBearish =
    hasValidEarly &&
    earlyBear !== null &&
    earlyBear >= 55 &&
    (em!.classification === 'Strong Developing Bearish Momentum' ||
      em!.classification === 'Emerging Bearish Momentum');

  const isWeakening =
    (hasValidAccel && input.acceleration.category === 'Decelerating') ||
    (hasValidEarly && em!.classification === 'Momentum Weakening') ||
    (hasValidVol &&
      input.unusualVolume.patternClassification === 'Weakening Volume' &&
      momentumDirection !== 'Neutral');

  if (
    momentumDirection === 'Bullish' &&
    isHighOrAboveVolume &&
    (directionalMovePct === null || directionalMovePct > 0)
  ) {
    classification = 'Bullish Momentum + High Volume';
  } else if (
    momentumDirection === 'Bearish' &&
    isHighOrAboveVolume &&
    (directionalMovePct === null || directionalMovePct < 0)
  ) {
    classification = 'Bearish Momentum + High Volume';
  } else if (isBullishAccel && isVolumeExpanding) {
    classification = 'Bullish Acceleration + Volume Expansion';
  } else if (isBearishAccel && isVolumeExpanding) {
    classification = 'Bearish Acceleration + Volume Expansion';
  } else if (isEmergingBullish) {
    classification = 'Emerging Bullish Momentum';
  } else if (isEmergingBearish) {
    classification = 'Emerging Bearish Momentum';
  } else if (isWeakening) {
    classification = 'Momentum Weakening';
  } else {
    classification = 'Neutral';
  }

  return {
    classification,
    momentumDirection,
    accelerationStatus: input.acceleration.category,
    volumeStatus: input.unusualVolume.detectionLevel,
    earlyMomentumScore: earlyScore,
    earlyBullishScore: earlyBull,
    earlyBearishScore: earlyBear,
    earlyClassification: em?.classification ?? 'Insufficient Data',
    liquidityStatus,
    dataFreshness,
    dataQualityStatus,
    dataSource: formatDataSourceLabel(input.source),
    timeframe: input.timeframe,
    lastUpdatedUtc: input.lastUpdatedUtc,
    isStaleData: isQuoteStale,
    staleNote,
    underlyingMetrics: {
      priceChangePct: input.priceChangePct,
      accelerationPp: accelPp,
      volumeRatio: volRatio,
      volumeMarketCapRatioPct: Number((input.volumeMarketCapRatio * 100).toFixed(2)),
      bullishScore: bullScore,
      bearishScore: bearScore,
    },
  };
}
