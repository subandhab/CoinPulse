import type { CurrencyCode } from '../types/market.ts';

const FX_MULTIPLIERS: Record<CurrencyCode, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  BTC: 1 / 98420.5,
  ETH: 1 / 3685.4,
};

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  BTC: '₿',
  ETH: 'Ξ',
};

export function convertFromUsd(
  usdValue: number,
  currency: CurrencyCode,
  btcPriceUsd?: number,
  ethPriceUsd?: number
): number {
  if (currency === 'BTC' && btcPriceUsd && btcPriceUsd > 0) {
    return usdValue / btcPriceUsd;
  }
  if (currency === 'ETH' && ethPriceUsd && ethPriceUsd > 0) {
    return usdValue / ethPriceUsd;
  }
  return usdValue * FX_MULTIPLIERS[currency];
}

export function formatPrice(
  usdPrice: number | null | undefined,
  currency: CurrencyCode = 'USD',
  btcPriceUsd?: number,
  ethPriceUsd?: number
): string {
  if (usdPrice === null || usdPrice === undefined || !Number.isFinite(usdPrice)) return '—';
  const val = convertFromUsd(usdPrice, currency, btcPriceUsd, ethPriceUsd);
  const sym = CURRENCY_SYMBOLS[currency];

  if (currency === 'BTC' || currency === 'ETH') {
    if (val >= 1) return `${sym}${val.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;
    if (val >= 0.001) return `${sym}${val.toFixed(6)}`;
    return `${sym}${val.toFixed(8)}`;
  }

  if (val >= 1000) {
    return `${sym}${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (val >= 1) {
    return `${sym}${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  }
  if (val >= 0.01) {
    return `${sym}${val.toFixed(4)}`;
  }
  if (val >= 0.0001) {
    return `${sym}${val.toFixed(6)}`;
  }
  return `${sym}${val.toFixed(8)}`;
}

export function formatSignedPriceDelta(
  usdDelta: number | null | undefined,
  currency: CurrencyCode = 'USD',
  btcPriceUsd?: number,
  ethPriceUsd?: number
): string {
  if (usdDelta === null || usdDelta === undefined || !Number.isFinite(usdDelta)) return '—';
  const sign = usdDelta > 0 ? '+' : usdDelta < 0 ? '-' : '';
  return `${sign}${formatPrice(Math.abs(usdDelta), currency, btcPriceUsd, ethPriceUsd)}`;
}

export function formatCompactCurrency(
  usdValue: number | null | undefined,
  currency: CurrencyCode = 'USD',
  btcPriceUsd?: number,
  ethPriceUsd?: number
): string {
  if (usdValue === null || usdValue === undefined || !Number.isFinite(usdValue)) return '—';
  const val = convertFromUsd(usdValue, currency, btcPriceUsd, ethPriceUsd);
  const sym = CURRENCY_SYMBOLS[currency];
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';

  if (abs >= 1e12) return `${sign}${sym}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${sym}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${sym}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${sym}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${sym}${abs.toFixed(2)}`;
}

export function formatCompactNumber(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const abs = Math.abs(val);
  if (abs >= 1e12) return `${(val / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
  return val.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function formatPercent(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}%`;
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}
