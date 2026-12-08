import type { MomentumBreakdown, MomentumLabel } from '../src/types/market.ts';

export interface MomentumInput {
  selectedChangePct: number | null;
  percentChange1h: number | null;
  percentChange24h: number | null;
  percentChange7d: number | null;
  volume24h: number;
  marketCap: number;
  volumeChange24h: number | null;
  timeframeMinutes: number;
}

export interface MomentumOutput {
  bullishScore: number | null;
  bearishScore: number | null;
  momentumStatus: MomentumLabel;
  breakdown: MomentumBreakdown;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * CoinPulse Transparent Momentum Scoring Formula (0 - 100)
 *
 * Weights:
 *   1. Price Momentum Magnitude (35%) - normalized directional % change scaled to timeframe
 *   2. Momentum Acceleration (20%)    - short-term velocity vs 24h baseline velocity
 *   3. Volume Expansion (20%)         - Volume/MarketCap turnover ratio & 24h volume delta
 *   4. Market Cap & Liquidity (15%)   - log10 liquidity depth from 24h trading volume
 *   5. Timeframe Consistency (10%)    - alignment across available timeframes (1h, 24h, 7d)
 */
export function calculateMomentumScores(input: MomentumInput): MomentumOutput {
  if (input.selectedChangePct === null || !Number.isFinite(input.selectedChangePct)) {
    return {
      bullishScore: null,
      bearishScore: null,
      momentumStatus: 'Insufficient Data',
      breakdown: {
        priceMomentumFactor: 0,
        accelerationFactor: 0,
        volumeExpansionFactor: 0,
        liquidityTierFactor: 0,
        consistencyFactor: 0,
        hasSufficientHistory: false,
        notes: 'Insufficient historical snapshot coverage for the selected timeframe.',
      },
    };
  }

  // Scale expected move range smoothly by sqrt(timeframeMinutes / 1440)
  // For 24h (1440m), +15% is strong (~85+); for 5m, +1.5% is strong; for 7d, +35% is strong
  const tfScale = Math.max(0.12, Math.sqrt(input.timeframeMinutes / 1440));
  const strongMovePct = 15 * tfScale;

  // 1. Price Momentum Factor (35%)
  const bullishPriceNorm = clamp((Math.max(0, input.selectedChangePct) / strongMovePct) * 85, 0, 100);
  const bearishPriceNorm = clamp((Math.max(0, -input.selectedChangePct) / strongMovePct) * 85, 0, 100);

  // 2. Acceleration Factor (20%): compare hourly velocity of selected timeframe vs 24h hourly average
  const selectedHourlyRate = input.selectedChangePct / Math.max(input.timeframeMinutes / 60, 0.0833);
  const baselineHourlyRate = (input.percentChange24h ?? input.selectedChangePct) / 24;
  const accelDiff = selectedHourlyRate - baselineHourlyRate;
  const bullishAccelNorm =
    input.selectedChangePct > 0 ? clamp(50 + accelDiff * 28, 0, 100) : clamp(20 + accelDiff * 10, 0, 50);
  const bearishAccelNorm =
    input.selectedChangePct < 0 ? clamp(50 + -accelDiff * 28, 0, 100) : clamp(20 + -accelDiff * 10, 0, 50);

  // 3. Volume Expansion Factor (20%): Volume/MarketCap turnover + 24h volume change
  const turnover = input.marketCap > 0 ? input.volume24h / input.marketCap : 0;
  // 0.02 (2% turnover) = 40, 0.10 (10%) = 75, 0.25+ = 95+
  const turnoverScore = clamp((Math.log10(Math.max(turnover, 0.0005) * 1000) / Math.log10(300)) * 90, 0, 100);
  const volChangeBonus =
    input.volumeChange24h !== null && Number.isFinite(input.volumeChange24h)
      ? clamp(input.volumeChange24h * 0.4, -15, 25)
      : 0;
  const volumeExpansionFactor = Math.round(clamp(turnoverScore + volChangeBonus, 0, 100));

  // 4. Liquidity Tier Factor (15%): log10 of 24h USD volume ($100k -> 35, $10M -> 65, $1B -> 95)
  const logVol = input.volume24h > 0 ? Math.log10(input.volume24h) : 0;
  const liquidityTierFactor = Math.round(clamp(((logVol - 4) / 5.5) * 90 + 10, 0, 100));

  // 5. Multi-timeframe consistency (10%)
  const timeframes = [input.selectedChangePct, input.percentChange1h, input.percentChange24h, input.percentChange7d].filter(
    (v): v is number => v !== null && Number.isFinite(v)
  );
  const bullishAligned = timeframes.filter((v) => v > 0).length;
  const bearishAligned = timeframes.filter((v) => v < 0).length;
  const bullishConsistency = timeframes.length > 0 ? (bullishAligned / timeframes.length) * 100 : 50;
  const bearishConsistency = timeframes.length > 0 ? (bearishAligned / timeframes.length) * 100 : 50;

  const rawBullish =
    bullishPriceNorm * 0.35 +
    bullishAccelNorm * 0.2 +
    volumeExpansionFactor * 0.2 +
    liquidityTierFactor * 0.15 +
    bullishConsistency * 0.1;

  const rawBearish =
    bearishPriceNorm * 0.35 +
    bearishAccelNorm * 0.2 +
    volumeExpansionFactor * 0.2 +
    liquidityTierFactor * 0.15 +
    bearishConsistency * 0.1;

  // Dampen score if price is moving opposite direction
  const bullishScore = Math.round(
    clamp(input.selectedChangePct >= 0 ? rawBullish : rawBullish * 0.35, 0, 100)
  );
  const bearishScore = Math.round(
    clamp(input.selectedChangePct <= 0 ? rawBearish : rawBearish * 0.35, 0, 100)
  );

  let momentumStatus: MomentumLabel = 'Neutral';
  if (input.selectedChangePct > 0) {
    if (bullishScore >= 80) momentumStatus = 'Very Strong Bullish Momentum';
    else if (bullishScore >= 65) momentumStatus = 'Strong Bullish Momentum';
    else if (bullishScore >= 50) momentumStatus = 'Moderate Bullish Momentum';
    else momentumStatus = 'Neutral';
  } else if (input.selectedChangePct < 0) {
    if (bearishScore >= 80) momentumStatus = 'Very Strong Bearish Momentum';
    else if (bearishScore >= 65) momentumStatus = 'Strong Bearish Momentum';
    else if (bearishScore >= 50) momentumStatus = 'Moderate Bearish Momentum';
    else momentumStatus = 'Neutral';
  }

  const dominantIsBullish = input.selectedChangePct >= 0;

  return {
    bullishScore,
    bearishScore,
    momentumStatus,
    breakdown: {
      priceMomentumFactor: Math.round(dominantIsBullish ? bullishPriceNorm : bearishPriceNorm),
      accelerationFactor: Math.round(dominantIsBullish ? bullishAccelNorm : bearishAccelNorm),
      volumeExpansionFactor,
      liquidityTierFactor,
      consistencyFactor: Math.round(dominantIsBullish ? bullishConsistency : bearishConsistency),
      hasSufficientHistory: true,
      notes:
        'Weighted composite of timeframe price velocity (35%), acceleration vs 24h trend (20%), volume turnover expansion (20%), liquidity depth (15%), and multi-timeframe alignment (10%).',
    },
  };
}
