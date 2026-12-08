import type {
  AccelerationCategory,
  AccelerationData,
  AccelerationWindow,
} from '../src/types/market.ts';
import { ACCELERATION_WINDOWS } from '../src/types/market.ts';
import { storage, type PriceSnapshot } from './storage.ts';

export function getAccelerationWindowMinutes(win: AccelerationWindow): number {
  return ACCELERATION_WINDOWS.find((w) => w.key === win)?.minutes ?? 15;
}

/**
 * Reproducible Momentum Acceleration Detector
 *
 * Uses two equal-length consecutive UTC windows:
 *   Previous Window: [T_now - 2*W, T_now - W]
 *   Current Window:  [T_now - W,   T_now]
 *
 * Formula:
 *   Previous Window Return (%) = ((Price(T_mid) - Price(T_prev)) / Price(T_prev)) * 100
 *   Current Window Return (%)  = ((Current Price - Price(T_mid)) / Price(T_mid)) * 100
 *   Momentum Acceleration (pp) = Current Window Return - Previous Window Return
 *
 * Safeguards:
 *   - Requires distinct, non-stale UTC snapshots for both T_mid and T_prev.
 *   - Rejects duplicated or overly close snapshots (spacing must be >= 40% of W).
 *   - Never invents or interpolates missing acceleration values.
 */
export function calculateCoinAcceleration(params: {
  coinId: number;
  currentPrice: number;
  currentPriceUtc: string;
  source: PriceSnapshot['data_source'];
  window: AccelerationWindow;
  strongThresholdPp?: number;
}): AccelerationData {
  const { coinId, currentPrice, currentPriceUtc, source, window, strongThresholdPp = 0.5 } = params;
  const windowMin = getAccelerationWindowMinutes(window);
  const windowMs = windowMin * 60_000;

  const parsedNow = Date.parse(currentPriceUtc);
  const nowMs = Number.isFinite(parsedNow) ? parsedNow : Date.now();
  const midTargetMs = nowMs - windowMs;
  const prevTargetMs = nowMs - 2 * windowMs;

  // Tolerance: up to 30% of window length (clamped between 90s and 4h)
  const toleranceMs = Math.min(4 * 3600_000, Math.max(90_000, windowMs * 0.3));

  const snapMid = storage.findClosestSnapshot(source, coinId, midTargetMs, toleranceMs);
  const snapPrev = storage.findClosestSnapshot(source, coinId, prevTargetMs, toleranceMs);

  if (!snapMid || !snapPrev || snapMid.price_usd <= 0 || snapPrev.price_usd <= 0 || currentPrice <= 0) {
    return {
      window,
      previousReturnPct: null,
      currentReturnPct: null,
      accelerationPp: null,
      category: 'Insufficient history',
      direction: 'Insufficient history',
      prevWindowStartUtc: null,
      midPointUtc: null,
      currentPriceUtc: new Date(nowMs).toISOString(),
      status: 'insufficient_history',
    };
  }

  // Reject duplicated or collapsed snapshots where both points resolve to nearly the same timestamp
  const minSeparationMs = windowMs * 0.4;
  const prevToMidGap = snapMid.timestamp_ms - snapPrev.timestamp_ms;
  const midToNowGap = nowMs - snapMid.timestamp_ms;

  if (snapMid.id === snapPrev.id || prevToMidGap < minSeparationMs || midToNowGap < minSeparationMs) {
    return {
      window,
      previousReturnPct: null,
      currentReturnPct: null,
      accelerationPp: null,
      category: 'Insufficient history',
      direction: 'Insufficient history',
      prevWindowStartUtc: snapPrev.timestamp,
      midPointUtc: snapMid.timestamp,
      currentPriceUtc: new Date(nowMs).toISOString(),
      status: 'stale_or_duplicate',
    };
  }

  const prevReturn = ((snapMid.price_usd - snapPrev.price_usd) / snapPrev.price_usd) * 100;
  const currReturn = ((currentPrice - snapMid.price_usd) / snapMid.price_usd) * 100;
  const accelerationPp = currReturn - prevReturn;

  const roundedPrev = Number(prevReturn.toFixed(2));
  const roundedCurr = Number(currReturn.toFixed(2));
  const roundedAccel = Number(accelerationPp.toFixed(2));
  const thr = Math.max(0.05, strongThresholdPp);

  let category: AccelerationCategory = 'Neutral';
  let direction: AccelerationData['direction'] = 'Neutral';

  // Classification rules:
  // A. Strong Bullish Acceleration: positive current move, current > previous, accel >= threshold
  if (roundedCurr > 0 && roundedCurr > roundedPrev && roundedAccel >= thr) {
    category = 'Strong Bullish Acceleration';
    direction = 'Bullish';
  }
  // C. Strong Bearish Acceleration: negative current move, current < previous, accel <= -threshold
  else if (roundedCurr < 0 && roundedCurr < roundedPrev && roundedAccel <= -thr) {
    category = 'Strong Bearish Acceleration';
    direction = 'Bearish';
  }
  // B. Early Bullish Acceleration: turning upward or modest positive move with positive acceleration
  else if (roundedAccel > 0 && (roundedCurr >= 0 || (roundedPrev < 0 && roundedCurr > roundedPrev * 0.6))) {
    category = 'Early Bullish Acceleration';
    direction = 'Bullish';
  }
  // D. Early Bearish Acceleration: turning downward or modest negative move with negative acceleration
  else if (roundedAccel < 0 && (roundedCurr <= 0 || (roundedPrev > 0 && roundedCurr < roundedPrev * 0.6))) {
    category = 'Early Bearish Acceleration';
    direction = 'Bearish';
  }
  // Decelerating: directional trend losing momentum (moving opposite to acceleration)
  else if ((roundedCurr > 0 && roundedAccel < 0) || (roundedCurr < 0 && roundedAccel > 0)) {
    category = 'Decelerating';
    direction = roundedCurr > 0 ? 'Bullish' : 'Bearish';
  } else {
    category = 'Neutral';
    direction = 'Neutral';
  }

  return {
    window,
    previousReturnPct: roundedPrev,
    currentReturnPct: roundedCurr,
    accelerationPp: roundedAccel,
    category,
    direction,
    prevWindowStartUtc: snapPrev.timestamp,
    midPointUtc: snapMid.timestamp,
    currentPriceUtc: new Date(nowMs).toISOString(),
    status: 'valid',
  };
}
