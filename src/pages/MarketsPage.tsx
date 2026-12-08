import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { CoinLogo } from '../components/CoinLogo.tsx';
import { DEFAULT_SCANNER_FILTERS, useApp } from '../context/AppContext.tsx';
import type { CoinMarketItem, ScannerFilters } from '../types/market.ts';
import { ALL_SECTORS } from '../types/market.ts';
import {
  formatCompactCurrency,
  formatCompactNumber,
  formatPercent,
  formatPrice,
  formatRelativeTime,
} from '../utils/format.ts';
import { fetchJson } from '../utils/api.ts';

type SortField =
  | 'rank'
  | 'price'
  | 'percentChange5m'
  | 'percentChange1h'
  | 'percentChange24h'
  | 'percentChange7d'
  | 'marketCap'
  | 'volume24h'
  | 'circulatingSupply';

export const MarketsPage: React.FC = () => {
  const {
    provider,
    currency,
    btcPriceUsd,
    ethPriceUsd,
    navigate,
    isCoinWatchlisted,
    toggleCoinWatchlist,
    capThresholds,
    systemStatus,
  } = useApp();

  const [items, setItems] = useState<CoinMarketItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [density, setDensity] = useState<'compact' | 'comfortable'>('compact');
  const [marketMeta, setMarketMeta] = useState<{
    dataSource: string;
    dataQualityStatus: string;
    lastUpdated: string;
  } | null>(null);

  const [search, setSearch] = useState('');
  const [rankMode, setRankMode] = useState<ScannerFilters['rankMode']>('top1000');
  const [rankMin, setRankMin] = useState(1);
  const [rankMax, setRankMax] = useState(1000);
  const [sector, setSector] = useState('');
  const [marketCapTier, setMarketCapTier] = useState<ScannerFilters['marketCapTier']>('all');
  const [volumePreset, setVolumePreset] = useState<ScannerFilters['volumePreset']>('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortField, setSortField] = useState<SortField>('rank');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const loadMarkets = useCallback(async () => {
    if (!systemStatus) return;
    if (!systemStatus.feedConfigured) {
      setLoading(false);
      setError('Live market feed requires CMC_API_KEY to be configured in your server environment secrets.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const filters: Partial<ScannerFilters> = {
        ...DEFAULT_SCANNER_FILTERS,
        excludeStablecoins: false,
        excludeWrapped: false,
        rankMode,
        rankMin,
        rankMax,
        sectors: sector ? [sector] : [],
        marketCapTier,
        volumePreset,
        search,
        sortBy: 'rank_asc',
      };

      const json = await fetchJson<{
        items?: CoinMarketItem[];
        dataSource?: string;
        dataQualityStatus?: string;
        lastUpdated?: string;
      }>('/api/scanner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          mode: 'markets',
          filters,
          capThresholds,
          page: 1,
          pageSize: 250,
        }),
      });

      setMarketMeta({
        dataSource: json.dataSource || 'CoinPulse Market Engine',
        dataQualityStatus: json.dataQualityStatus || 'Live',
        lastUpdated: json.lastUpdated || new Date().toISOString(),
      });

      let list = (json.items || []) as CoinMarketItem[];
      const minP = minPrice ? Number(minPrice) : null;
      const maxP = maxPrice ? Number(maxPrice) : null;
      if (minP !== null && Number.isFinite(minP)) list = list.filter((c) => c.price >= minP);
      if (maxP !== null && Number.isFinite(maxP)) list = list.filter((c) => c.price <= maxP);

      // Client-side exact column sorting
      list.sort((a, b) => {
        const av = (a[sortField] as number | null) ?? -Infinity;
        const bv = (b[sortField] as number | null) ?? -Infinity;
        return sortDir === 'asc' ? av - bv : bv - av;
      });

      setTotalCount(list.length);
      const tPages = Math.max(1, Math.ceil(list.length / pageSize));
      setTotalPages(tPages);
      const safePage = Math.min(page, tPages);
      const start = (safePage - 1) * pageSize;
      setItems(list.slice(start, start + pageSize));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load markets');
    } finally {
      setLoading(false);
    }
  }, [
    provider,
    rankMode,
    rankMin,
    rankMax,
    sector,
    marketCapTier,
    volumePreset,
    search,
    minPrice,
    maxPrice,
    sortField,
    sortDir,
    page,
    pageSize,
    capThresholds,
    systemStatus,
  ]);

  useEffect(() => {
    void loadMarkets();
  }, [loadMarkets, systemStatus?.lastCollectionAt]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'rank' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown className="inline h-3 w-3 opacity-40 ml-1" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="inline h-3 w-3 text-[#3861FB] ml-1" />
    ) : (
      <ArrowDown className="inline h-3 w-3 text-[#3861FB] ml-1" />
    );
  };

  const rowPad = density === 'compact' ? 'py-2' : 'py-3.5';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#14213D] dark:text-white">
            All Cryptocurrencies
          </h1>
          <p className="text-sm text-[#687386] dark:text-slate-400">
            Complete cryptocurrency market explorer with multi-timeframe changes and ranking filters
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E5EAF2] bg-white p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
            <button
              onClick={() => setDensity('compact')}
              className={`rounded-md px-2.5 py-1 font-medium ${
                density === 'compact'
                  ? 'bg-[#EAF1FF] text-[#3861FB] dark:bg-slate-800 dark:text-blue-400'
                  : 'text-[#687386]'
              }`}
            >
              Compact
            </button>
            <button
              onClick={() => setDensity('comfortable')}
              className={`rounded-md px-2.5 py-1 font-medium ${
                density === 'comfortable'
                  ? 'bg-[#EAF1FF] text-[#3861FB] dark:bg-slate-800 dark:text-blue-400'
                  : 'text-[#687386]'
              }`}
            >
              Comfortable
            </button>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-[#E5EAF2] bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name or symbol..."
            className="h-9 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-3 text-xs text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />

          <select
            value={rankMode}
            onChange={(e) => {
              setRankMode(e.target.value as ScannerFilters['rankMode']);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="top100">Top 100</option>
            <option value="top200">Top 200</option>
            <option value="top300">Top 300</option>
            <option value="top400">Top 400</option>
            <option value="top500">Top 500</option>
            <option value="top750">Top 750</option>
            <option value="top1000">Top 1000</option>
            <option value="custom">Custom Rank Range</option>
          </select>

          <select
            value={sector}
            onChange={(e) => {
              setSector(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="">All Sectors</option>
            {ALL_SECTORS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={marketCapTier}
            onChange={(e) => {
              setMarketCapTier(e.target.value as ScannerFilters['marketCapTier']);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="all">All Market Caps</option>
            <option value="micro">Micro Cap</option>
            <option value="small">Small Cap</option>
            <option value="mid">Mid Cap</option>
            <option value="large">Large Cap</option>
          </select>

          <select
            value={volumePreset}
            onChange={(e) => {
              setVolumePreset(e.target.value as ScannerFilters['volumePreset']);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="all">All Volumes</option>
            <option value="100k">Vol &gt; $100K</option>
            <option value="500k">Vol &gt; $500K</option>
            <option value="1m">Vol &gt; $1M</option>
            <option value="10m">Vol &gt; $10M</option>
            <option value="50m">Vol &gt; $50M</option>
            <option value="100m">Vol &gt; $100M</option>
          </select>

          <div className="flex items-center gap-1.5">
            <input
              type="number"
              placeholder="Min $"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              className="h-9 w-1/2 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <input
              type="number"
              placeholder="Max $"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="h-9 w-1/2 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>

        {rankMode === 'custom' && (
          <div className="mt-3 flex items-center gap-3 text-xs">
            <span className="text-[#687386]">Custom Rank Range:</span>
            <input
              type="number"
              min={1}
              value={rankMin}
              onChange={(e) => setRankMin(Number(e.target.value) || 1)}
              className="h-8 w-24 rounded-lg border border-[#E5EAF2] px-2.5 font-mono-num dark:border-slate-700 dark:bg-slate-900"
            />
            <span>to</span>
            <input
              type="number"
              min={1}
              value={rankMax}
              onChange={(e) => setRankMax(Number(e.target.value) || 1000)}
              className="h-8 w-24 rounded-lg border border-[#E5EAF2] px-2.5 font-mono-num dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[#E34D59]/30 bg-white p-4 text-xs text-[#E34D59] dark:bg-[#111A2E]">
          {error}
        </div>
      )}

      {/* 14-Column Sticky Table */}
      <div className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="overflow-x-auto max-h-[72vh]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-20 bg-[#F5F8FC] border-b border-[#E5EAF2] text-[#687386] dark:bg-slate-900 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th onClick={() => handleSort('rank')} className="cursor-pointer px-3 py-3 font-semibold whitespace-nowrap">
                  Rank {renderSortIcon('rank')}
                </th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">Cryptocurrency</th>
                <th className="px-2 py-3 font-semibold whitespace-nowrap">Symbol</th>
                <th onClick={() => handleSort('price')} className="cursor-pointer px-3 py-3 text-right font-semibold whitespace-nowrap">
                  Price {renderSortIcon('price')}
                </th>
                <th onClick={() => handleSort('percentChange5m')} className="cursor-pointer px-3 py-3 text-right font-semibold whitespace-nowrap">
                  5m % {renderSortIcon('percentChange5m')}
                </th>
                <th onClick={() => handleSort('percentChange1h')} className="cursor-pointer px-3 py-3 text-right font-semibold whitespace-nowrap">
                  1h % {renderSortIcon('percentChange1h')}
                </th>
                <th onClick={() => handleSort('percentChange24h')} className="cursor-pointer px-3 py-3 text-right font-semibold whitespace-nowrap">
                  24h % {renderSortIcon('percentChange24h')}
                </th>
                <th onClick={() => handleSort('percentChange7d')} className="cursor-pointer px-3 py-3 text-right font-semibold whitespace-nowrap">
                  7d % {renderSortIcon('percentChange7d')}
                </th>
                <th onClick={() => handleSort('marketCap')} className="cursor-pointer px-3 py-3 text-right font-semibold whitespace-nowrap">
                  Market Cap {renderSortIcon('marketCap')}
                </th>
                <th onClick={() => handleSort('volume24h')} className="cursor-pointer px-3 py-3 text-right font-semibold whitespace-nowrap">
                  24h Volume {renderSortIcon('volume24h')}
                </th>
                <th onClick={() => handleSort('circulatingSupply')} className="cursor-pointer px-3 py-3 text-right font-semibold whitespace-nowrap">
                  Circ. Supply {renderSortIcon('circulatingSupply')}
                </th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">Sector</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">CoinPulse Intelligence</th>
                <th className="px-3 py-3 font-semibold whitespace-nowrap">Updated</th>
                <th className="px-3 py-3 text-center font-semibold whitespace-nowrap">Watch</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
              {loading && items.length === 0 ? (
                Array.from({ length: 12 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={15} className="px-4 py-3">
                      <div className="h-4 animate-pulse rounded bg-[#F5F8FC] dark:bg-slate-800" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={15} className="px-4 py-12 text-center text-sm text-[#687386]">
                    No cryptocurrencies matched your current filters.
                  </td>
                </tr>
              ) : (
                items.map((c) => {
                  const starred = isCoinWatchlisted(c.id);
                  return (
                    <tr
                      key={c.id}
                      onClick={() => navigate('coin', { coinId: c.id })}
                      className="cursor-pointer hover:bg-[#F5F8FC]/85 dark:hover:bg-slate-800/40"
                    >
                      <td className={`px-3 ${rowPad} font-mono-num text-[#687386] dark:text-slate-400`}>
                        #{c.rank}
                      </td>
                      <td className={`px-3 ${rowPad} whitespace-nowrap`}>
                        <div className="flex items-center gap-2.5">
                          <CoinLogo logo={c.logo} symbol={c.symbol} name={c.name} size={24} />
                          <span className="font-semibold text-[#14213D] dark:text-white">
                            {c.name}
                          </span>
                        </div>
                      </td>
                      <td className={`px-2 ${rowPad} font-mono-num font-semibold text-[#687386] dark:text-slate-400`}>
                        {c.symbol}
                      </td>
                      <td className={`px-3 ${rowPad} text-right font-mono-num font-semibold text-[#14213D] dark:text-white whitespace-nowrap`}>
                        {formatPrice(c.price, currency, btcPriceUsd, ethPriceUsd)}
                      </td>
                      <td
                        className={`px-3 ${rowPad} text-right font-mono-num font-medium whitespace-nowrap ${
                          c.percentChange5m === null
                            ? 'text-[#687386]'
                            : c.percentChange5m >= 0
                            ? 'text-[#16A36A]'
                            : 'text-[#E34D59]'
                        }`}
                      >
                        {c.percentChange5m === null ? 'Collecting' : formatPercent(c.percentChange5m)}
                      </td>
                      <td
                        className={`px-3 ${rowPad} text-right font-mono-num font-medium whitespace-nowrap ${
                          (c.percentChange1h ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                        }`}
                      >
                        {formatPercent(c.percentChange1h)}
                      </td>
                      <td
                        className={`px-3 ${rowPad} text-right font-mono-num font-semibold whitespace-nowrap ${
                          (c.percentChange24h ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                        }`}
                      >
                        {formatPercent(c.percentChange24h)}
                      </td>
                      <td
                        className={`px-3 ${rowPad} text-right font-mono-num font-medium whitespace-nowrap ${
                          (c.percentChange7d ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                        }`}
                      >
                        {formatPercent(c.percentChange7d)}
                      </td>
                      <td className={`px-3 ${rowPad} text-right font-mono-num text-[#14213D] dark:text-slate-200 whitespace-nowrap`}>
                        {formatCompactCurrency(c.marketCap, currency, btcPriceUsd, ethPriceUsd)}
                      </td>
                      <td className={`px-3 ${rowPad} text-right font-mono-num text-[#687386] dark:text-slate-400 whitespace-nowrap`}>
                        {formatCompactCurrency(c.volume24h, currency, btcPriceUsd, ethPriceUsd)}
                      </td>
                      <td className={`px-3 ${rowPad} text-right font-mono-num text-[#687386] dark:text-slate-400 whitespace-nowrap`}>
                        {formatCompactNumber(c.circulatingSupply)} {c.symbol}
                      </td>
                      <td className={`px-3 ${rowPad} text-[#687386] dark:text-slate-400 whitespace-nowrap`}>
                        {c.sector}
                      </td>
                      <td className={`px-3 ${rowPad} whitespace-nowrap`}>
                        {c.intelligence ? (
                          <div>
                            <div
                              className={`text-[11px] font-semibold ${
                                c.intelligence.classification.includes('Bullish')
                                  ? 'text-[#16A36A] dark:text-emerald-400'
                                  : c.intelligence.classification.includes('Bearish')
                                  ? 'text-[#E34D59] dark:text-rose-400'
                                  : c.intelligence.classification === 'Momentum Weakening'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-[#687386] dark:text-slate-400'
                              }`}
                            >
                              {c.intelligence.classification}
                            </div>
                            <div className="text-[10px] text-[#687386] dark:text-slate-400">
                              {c.intelligence.liquidityStatus} · {c.intelligence.dataQualityStatus}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#687386]">—</span>
                        )}
                      </td>
                      <td className={`px-3 ${rowPad} font-mono-num text-[#687386] dark:text-slate-400 whitespace-nowrap`}>
                        {formatRelativeTime(c.lastUpdated)}
                      </td>
                      <td
                        className={`px-3 ${rowPad} text-center`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCoinWatchlist(c.id);
                        }}
                      >
                        <button
                          aria-label="Toggle watchlist"
                          className={`rounded p-1 hover:bg-[#EAF1FF] dark:hover:bg-slate-800 ${
                            starred ? 'text-amber-500' : 'text-[#687386] dark:text-slate-500'
                          }`}
                        >
                          <Star className={`h-4 w-4 ${starred ? 'fill-amber-500' : ''}`} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF2] px-4 py-3 text-xs text-[#687386] dark:border-slate-800 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Showing <strong className="font-mono-num text-[#14213D] dark:text-white">{items.length}</strong> of{' '}
              <strong className="font-mono-num text-[#14213D] dark:text-white">{totalCount}</strong> assets
              {marketMeta && (
                <>
                  {' '}· 24h TF · {marketMeta.dataSource} ·{' '}
                  <strong className="text-[#14213D] dark:text-slate-200">{marketMeta.dataQualityStatus}</strong> ·{' '}
                  <span className="font-mono-num">{marketMeta.lastUpdated.slice(11, 19)}Z</span>
                </>
              )}
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="h-7 rounded border border-[#E5EAF2] bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-7 items-center gap-1 rounded border border-[#E5EAF2] px-2.5 disabled:opacity-40 dark:border-slate-700"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="font-mono-num">
              Page {page} of {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-7 items-center gap-1 rounded border border-[#E5EAF2] px-2.5 disabled:opacity-40 dark:border-slate-700"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
