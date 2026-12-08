import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Star } from 'lucide-react';
import { CoinLogo } from '../components/CoinLogo.tsx';
import { useApp } from '../context/AppContext.tsx';
import type { CoinMarketItem, SectorSummary } from '../types/market.ts';
import { formatCompactCurrency, formatPercent, formatPrice } from '../utils/format.ts';
import { fetchJson } from '../utils/api.ts';

type SectorSort =
  | 'perf_desc'
  | 'perf_asc'
  | 'mcap_desc'
  | 'vol_desc'
  | 'bullish_desc'
  | 'bearish_desc';

export const SectorsPage: React.FC = () => {
  const {
    provider,
    currency,
    btcPriceUsd,
    ethPriceUsd,
    navigate,
    selectedSectorFilter,
    isCoinWatchlisted,
    toggleCoinWatchlist,
    systemStatus,
  } = useApp();

  const [sectors, setSectors] = useState<SectorSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SectorSort>('perf_desc');
  const [activeSector, setActiveSector] = useState<string | null>(selectedSectorFilter);
  const [constituents, setConstituents] = useState<CoinMarketItem[]>([]);
  const [loadingCoins, setLoadingCoins] = useState(false);

  const loadSectors = useCallback(async () => {
    if (!systemStatus) return;
    if (!systemStatus.feedConfigured) {
      setLoading(false);
      setError('Live market feed requires CMC_API_KEY to be configured in your server environment secrets.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const json = await fetchJson<{ sectors?: SectorSummary[] }>(`/api/sectors?provider=${provider}`);
      setSectors(json.sectors || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sector analytics');
    } finally {
      setLoading(false);
    }
  }, [provider, systemStatus]);

  useEffect(() => {
    void loadSectors();
  }, [loadSectors, systemStatus?.lastCollectionAt]);

  useEffect(() => {
    if (!activeSector) {
      setConstituents([]);
      return;
    }
    if (!systemStatus?.feedConfigured) {
      setLoadingCoins(false);
      return;
    }
    setLoadingCoins(true);
    fetchJson<{ items?: CoinMarketItem[] }>('/api/scanner', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider,
        mode: 'markets',
        filters: {
          rankMode: 'top1000',
          sectors: [activeSector],
          sortBy: 'change_desc',
          timeframe: '24h',
          excludeStablecoins: false,
          excludeWrapped: false,
          excludeInactive: false,
        },
        page: 1,
        pageSize: 100,
      }),
    })
      .then((d) => setConstituents(d.items || []))
      .catch(() => {})
      .finally(() => setLoadingCoins(false));
  }, [activeSector, provider, systemStatus?.feedConfigured]);

  const sortedSectors = useMemo(() => {
    const list = [...sectors];
    list.sort((a, b) => {
      switch (sortBy) {
        case 'perf_desc':
          return b.avgChange24h - a.avgChange24h;
        case 'perf_asc':
          return a.avgChange24h - b.avgChange24h;
        case 'mcap_desc':
          return b.totalMarketCap - a.totalMarketCap;
        case 'vol_desc':
          return b.totalVolume24h - a.totalVolume24h;
        case 'bullish_desc':
          return b.bullishMomentumScore - a.bullishMomentumScore;
        case 'bearish_desc':
          return b.bearishMomentumScore - a.bearishMomentumScore;
      }
    });
    return list;
  }, [sectors, sortBy]);

  if (activeSector) {
    const sectorObj = sectors.find((s) => s.name === activeSector);
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveSector(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-3 py-1.5 text-xs font-semibold text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Sectors
            </button>
            <div>
              <h1 className="text-xl font-bold text-[#14213D] dark:text-white">{activeSector}</h1>
              {sectorObj && (
                <p className="text-xs text-[#687386] dark:text-slate-400">
                  {sectorObj.coinCount} coins · Cap{' '}
                  {formatCompactCurrency(sectorObj.totalMarketCap, currency, btcPriceUsd, ethPriceUsd)} · Avg 24h{' '}
                  <span className={sectorObj.avgChange24h >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'}>
                    {formatPercent(sectorObj.avgChange24h)}
                  </span>
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F8FC] border-b border-[#E5EAF2] text-[#687386] dark:bg-slate-900 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Rank</th>
                  <th className="px-3 py-3 font-semibold">Coin</th>
                  <th className="px-3 py-3 text-right font-semibold">Price</th>
                  <th className="px-3 py-3 text-right font-semibold">1h %</th>
                  <th className="px-3 py-3 text-right font-semibold">24h %</th>
                  <th className="px-3 py-3 text-right font-semibold">7d %</th>
                  <th className="px-3 py-3 text-right font-semibold">Market Cap</th>
                  <th className="px-3 py-3 text-right font-semibold">24h Volume</th>
                  <th className="px-4 py-3 text-center font-semibold">Watch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
                {loadingCoins ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-[#687386]">
                      Loading sector constituents...
                    </td>
                  </tr>
                ) : (
                  constituents.map((c) => {
                    const starred = isCoinWatchlisted(c.id);
                    return (
                      <tr
                        key={c.id}
                        onClick={() => navigate('coin', { coinId: c.id })}
                        className="cursor-pointer hover:bg-[#F5F8FC]/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-2.5 font-mono-num text-[#687386]">#{c.rank}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <CoinLogo logo={c.logo} symbol={c.symbol} name={c.name} size={24} />
                            <span className="font-semibold text-[#14213D] dark:text-white">{c.name}</span>
                            <span className="text-[11px] text-[#687386]">{c.symbol}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-semibold">
                          {formatPrice(c.price, currency, btcPriceUsd, ethPriceUsd)}
                        </td>
                        <td className={`px-3 py-2.5 text-right font-mono-num ${(c.percentChange1h ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'}`}>
                          {formatPercent(c.percentChange1h)}
                        </td>
                        <td className={`px-3 py-2.5 text-right font-mono-num font-bold ${(c.percentChange24h ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'}`}>
                          {formatPercent(c.percentChange24h)}
                        </td>
                        <td className={`px-3 py-2.5 text-right font-mono-num ${(c.percentChange7d ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'}`}>
                          {formatPercent(c.percentChange7d)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatCompactCurrency(c.marketCap, currency, btcPriceUsd, ethPriceUsd)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-[#687386]">
                          {formatCompactCurrency(c.volume24h, currency, btcPriceUsd, ethPriceUsd)}
                        </td>
                        <td
                          className="px-4 py-2.5 text-center"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCoinWatchlist(c.id);
                          }}
                        >
                          <Star className={`inline h-4 w-4 ${starred ? 'fill-amber-500 text-amber-500' : 'text-[#687386]'}`} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#14213D] dark:text-white">
            Sector Analytics
          </h1>
          <p className="text-sm text-[#687386] dark:text-slate-400">
            Performance heatmap and constituent metrics across all cryptocurrency sectors
          </p>
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SectorSort)}
          className="h-9 rounded-lg border border-[#E5EAF2] bg-white px-3 text-xs font-medium text-[#14213D] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          <option value="perf_desc">Sort: Highest 24h Performance</option>
          <option value="perf_asc">Sort: Lowest 24h Performance</option>
          <option value="mcap_desc">Sort: Highest Market Cap</option>
          <option value="vol_desc">Sort: Highest 24h Volume</option>
          <option value="bullish_desc">Sort: Strongest Bullish Momentum</option>
          <option value="bearish_desc">Sort: Strongest Bearish Momentum</option>
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-[#E34D59]/30 bg-white p-4 text-xs text-[#E34D59] dark:bg-[#111A2E]">
          {error}
        </div>
      )}

      {/* Sector Performance Heatmap */}
      <section className="rounded-xl border border-[#E5EAF2] bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
        <h2 className="text-sm font-bold text-[#14213D] dark:text-white mb-3">
          Sector Performance Heatmap (24h Avg Change)
        </h2>
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="h-20 animate-pulse rounded-lg bg-[#F5F8FC] dark:bg-slate-800" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {sortedSectors.map((s) => {
              const pos = s.avgChange24h >= 0;
              const strong = Math.abs(s.avgChange24h) >= 6;
              const bgClass = pos
                ? strong
                  ? 'bg-[#16A36A] text-white border-[#16A36A]'
                  : 'bg-[#16A36A]/12 text-[#14213D] border-[#16A36A]/30 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-700/40'
                : strong
                ? 'bg-[#E34D59] text-white border-[#E34D59]'
                : 'bg-[#E34D59]/12 text-[#14213D] border-[#E34D59]/30 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-700/40';

              return (
                <button
                  key={s.name}
                  onClick={() => setActiveSector(s.name)}
                  className={`rounded-lg border p-3 text-left transition-transform hover:-translate-y-0.5 ${bgClass}`}
                >
                  <div className="text-xs font-semibold truncate">{s.name}</div>
                  <div className="mt-1 font-mono-num text-base font-bold">
                    {formatPercent(s.avgChange24h)}
                  </div>
                  <div className="mt-1 text-[10px] opacity-80">
                    {s.coinCount} coins · {formatCompactCurrency(s.totalMarketCap, currency, btcPriceUsd, ethPriceUsd)}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Detailed Sector Table */}
      <section className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F8FC] border-b border-[#E5EAF2] text-[#687386] dark:bg-slate-900 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Sector</th>
                <th className="px-3 py-3 text-right font-semibold">Coins</th>
                <th className="px-3 py-3 text-right font-semibold">Total Market Cap</th>
                <th className="px-3 py-3 text-right font-semibold">24h Volume</th>
                <th className="px-3 py-3 text-right font-semibold">Avg 24h %</th>
                <th className="px-3 py-3 font-semibold">Top Performer</th>
                <th className="px-3 py-3 font-semibold">Worst Performer</th>
                <th className="px-4 py-3 text-right font-semibold">Sector Momentum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
              {sortedSectors.map((s) => (
                <tr
                  key={s.name}
                  onClick={() => setActiveSector(s.name)}
                  className="cursor-pointer hover:bg-[#F5F8FC]/80 dark:hover:bg-slate-800/40"
                >
                  <td className="px-4 py-3 font-semibold text-[#14213D] dark:text-white">
                    {s.name}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-num text-[#687386] dark:text-slate-400">
                    {s.coinCount}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-num text-[#14213D] dark:text-slate-200">
                    {formatCompactCurrency(s.totalMarketCap, currency, btcPriceUsd, ethPriceUsd)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-num text-[#687386] dark:text-slate-400">
                    {formatCompactCurrency(s.totalVolume24h, currency, btcPriceUsd, ethPriceUsd)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-mono-num font-bold ${
                      s.avgChange24h >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                    }`}
                  >
                    {formatPercent(s.avgChange24h)}
                  </td>
                  <td className="px-3 py-3">
                    {s.topCoin ? (
                      <span className="font-medium text-[#14213D] dark:text-slate-200">
                        {s.topCoin.symbol}{' '}
                        <span className="font-mono-num text-[#16A36A]">
                          {formatPercent(s.topCoin.change24h)}
                        </span>
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {s.worstCoin ? (
                      <span className="font-medium text-[#14213D] dark:text-slate-200">
                        {s.worstCoin.symbol}{' '}
                        <span className="font-mono-num text-[#E34D59]">
                          {formatPercent(s.worstCoin.change24h)}
                        </span>
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num">
                    <span className="text-[#16A36A] font-semibold">{s.bullishMomentumScore}</span>
                    <span className="mx-1 text-[#687386]">/</span>
                    <span className="text-[#E34D59] font-semibold">{s.bearishMomentumScore}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
