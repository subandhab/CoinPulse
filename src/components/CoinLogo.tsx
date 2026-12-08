import React, { useState } from 'react';

interface CoinLogoProps {
  logo?: string;
  symbol: string;
  name: string;
  size?: number;
}

const PALETTE = [
  '#3861FB',
  '#14213D',
  '#16A36A',
  '#2563EB',
  '#0284C7',
  '#4F46E5',
  '#0D9488',
  '#D97706',
];

function getColorForSymbol(symbol: string): string {
  let hash = 0;
  for (let i = 0; i < symbol.length; i++) {
    hash = (hash * 31 + symbol.charCodeAt(i)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length];
}

export const CoinLogo: React.FC<CoinLogoProps> = ({ logo, symbol, name, size = 28 }) => {
  const [failed, setFailed] = useState(false);

  if (!logo || failed) {
    const bg = getColorForSymbol(symbol);
    const label = symbol.slice(0, 3).toUpperCase();
    return (
      <div
        style={{ width: size, height: size, backgroundColor: bg }}
        className="inline-flex shrink-0 items-center justify-center rounded-full text-white font-semibold select-none"
        aria-label={name}
      >
        <span style={{ fontSize: Math.max(9, Math.round(size * 0.34)) }}>{label}</span>
      </div>
    );
  }

  return (
    <img
      src={logo}
      alt={`${name} (${symbol}) logo`}
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className="shrink-0 rounded-full object-cover bg-[#F5F8FC] dark:bg-slate-800"
    />
  );
};
