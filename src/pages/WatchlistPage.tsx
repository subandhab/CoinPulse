import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Plus, Star, Trash2 } from 'lucide-react';
import { CoinLogo } from '../components/CoinLogo.tsx';
import { useApp } from '../context/AppContext.tsx';
import type { CoinMarketItem, TimeframeKey } from '../types/market.ts';
import { TIMEFRAME_OPTIONS } from '../types/market.ts';
import { formatCompactCurrency, formatPercent, formatPrice } from '../utils/format.ts';
import { fetchJson } from '../utils/api.ts';

export const WatchlistPage: React.FC = () => {
  const {
    provider,
    currency,
    btcPriceUsd,
    ethPriceUsd,
    watchlists,
    activeWatchlistId,
    setActiveWatchlistId,
    toggleCoinWatchlist,
    createWatchlist,
    deleteWatchlist,
    navigate,
    setAlertModalCoin,
    user,
    systemStatus,
  } = useApp();

  const [timeframe, setTimeframe] = useState<TimeframeKey>('24h');
  const [coins, setCoins] = useState<CoinMarketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newListName, setNewListName] = useState('');
  const [sortBy, setSortBy] = useState<'rank' | 'price' | 'change' | 'cap' | 'volume'>('rank');
  const [addSearch, setAddSearch] = useState('');
  const [addResults, setAddResults] = useState<CoinMarketItem[]>([]);

  const activeList = watchlists.find((w) => w.id === activeWatchlistId) || watchlists[0];

  const loadCoins = useCallback(async () => {
    if (!activeList || activeList.coinIds.length === 0) {
      setCoins([]);
      setLoading(false);
      return;
    }
    if (!systemStatus) return;
    if (!systemStatus.feedConfigured) {
      setLoading(false);
      setError('Live market feed requires CMC_API_KEY to be configured in your server environment secrets.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const ids = activeList.coinIds.join(',');
      const json = await fetchJson<{ items: CoinMarketItem[] }>(
        `/api/markets?provider=${provider}&timeframe=${timeframe}&ids=${encodeURIComponent(ids)}`
      );
      setCoins(json.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load watchlist assets');
    } finally {
      setLoading(false);
    }
  }, [activeList, provider, timeframe, systemStatus]);

  useEffect(() => {
    void loadCoins();
  }, [loadCoins, systemStatus?.lastCollectionAt]);

  useEffect(() => {
    if (!addSearch.trim() || !systemStatus?.feedConfigured) {
      setAddResults([]);
      return;
    }
    const t = setTimeout(() => {
      fetchJson<{ results?: CoinMarketItem[] }>(
        `/api/search?q=${encodeURIComponent(addSearch)}&provider=${provider}`
      )
        .then((d) => setAddResults((d.results || []).slice(0, 5)))
        .catch(() => setAddResults([]));
    }, 150);
    return () => clearTimeout(t);
  }, [addSearch, provider, systemStatus?.feedConfigured]);

  const sortedCoins = [...coins].sort((a, b) => {
    switch (sortBy) {
      case 'price':
        return b.price - a.price;
      case 'change':
        return (b.selectedTimeframeChangePct ?? -Infinity) - (a.selectedTimeframeChangePct ?? -Infinity);
      case 'cap':
        return b.marketCap - a.marketCap;
      case 'volume':
        return b.volume24h - a.volume24h;
      case 'rank':
      default:
        return a.rank - b.rank;
    }
  });

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    createWatchlist(newListName);
    setNewListName('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#14213D] dark:text-white">
            Watchlists
          </h1>
          <p className="text-sm text-[#687386] dark:text-slate-400">
            {user
              ? `Synced to your CoinPulse account (${user.email})`
              : 'Stored locally in your browser · Sign in via Account to sync across sessions'}
          </p>
        </div>

        <form onSubmit={handleCreateList} className="flex items-center gap-2">
          <input
            type="text"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="New watchlist name..."
            className="h-9 w-44 rounded-lg border border-[#E5EAF2] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          <button
            type="submit"
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#3861FB] px-3 text-xs font-semibold text-white hover:bg-[#2950E8]"
          >
            <Plus className="h-3.5 w-3.5" />
            Create
          </button>
        </form>
      </div>

      {/* Watchlist Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {watchlists.map((w) => {
            const active = w.id === activeList?.id;
            return (
              <div key={w.id} className="inline-flex items-center">
                <button
                  onClick={() => setActiveWatchlistId(w.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#3861FB] bg-[#EAF1FF] text-[#3861FB] dark:bg-[#3861FB]/20 dark:text-blue-400'
                      : 'border-[#E5EAF2] bg-white text-[#687386] hover:text-[#14213D] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
                  }`}
                >
                  {w.name} ({w.coinIds.length})
                </button>
                {watchlists.length > 1 && active && (
                  <button
                    onClick={() => deleteWatchlist(w.id)}
                    title="Delete watchlist"
                    className="ml-1 rounded p-1 text-[#687386] hover:text-[#E34D59]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Timeframe + Sort + Quick Add */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <input
              type="text"
              value={addSearch}
              onChange={(e) => setAddSearch(e.target.value)}
              placeholder="Quick add coin..."
              className="h-8 w-44 rounded-lg border border-[#E5EAF2] bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            {addResults.length > 0 && (
              <div className="absolute right-0 top-9 z-30 w-64 rounded-xl border border-[#E5EAF2] bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-[#111A2E]">
                {addResults.map((r) => {
                  const already = activeList?.coinIds.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      onClick={() => {
                        if (!already && activeList) toggleCoinWatchlist(r.id, activeList.id);
                        setAddSearch('');
                        setAddResults([]);
                      }}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-[#F5F8FC] dark:hover:bg-slate-800"
                    >
                      <span className="font-medium">
                        {r.name} ({r.symbol})
                      </span>
                      <span className="text-[11px] font-semibold text-[#3861FB]">
                        {already ? 'Added' : '+ Add'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as TimeframeKey)}
            className="h-8 rounded-lg border border-[#E5EAF2] bg-white px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            {TIMEFRAME_OPTIONS.map((t) => (
              <option key={t.key} value={t.key}>
                TF: {t.label}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-8 rounded-lg border border-[#E5EAF2] bg-white px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="rank">Sort: Rank</option>
            <option value="change">Sort: {timeframe} Change</option>
            <option value="price">Sort: Price</option>
            <option value="cap">Sort: Market Cap</option>
            <option value="volume">Sort: 24h Volume</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#E34D59]/30 bg-white p-4 text-xs text-[#E34D59] dark:bg-[#111A2E]">
          {error}
        </div>
      )}

      {/* Watchlist Table */}
      <div className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F8FC] border-b border-[#E5EAF2] text-[#687386] dark:bg-slate-900 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Rank</th>
                <th className="px-3 py-3 font-semibold">Coin</th>
                <th className="px-3 py-3 text-right font-semibold">Price</th>
                <th className="px-3 py-3 text-right font-semibold">{timeframe} Change</th>
                <th className="px-3 py-3 text-right font-semibold">24h Change</th>
                <th className="px-3 py-3 text-right font-semibold">Market Cap</th>
                <th className="px-3 py-3 text-right font-semibold">24h Volume</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#687386]">
                    Loading watchlist assets...
                  </td>
                </tr>
              ) : sortedCoins.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-[#687386]">
                    This watchlist has no coins yet. Use "Quick add coin" above or click the star icon on any table.
                  </td>
                </tr>
              ) : (
                sortedCoins.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => navigate('coin', { coinId: c.id })}
                    className="cursor-pointer hover:bg-[#F5F8FC]/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3 font-mono-num text-[#687386]">#{c.rank}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        <CoinLogo logo={c.logo} symbol={c.symbol} name={c.name} size={24} />
                        <div>
                          <span className="font-semibold text-[#14213D] dark:text-white">{c.name}</span>
                          <span className="ml-1.5 text-[11px] text-[#687386]">{c.symbol}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono-num font-semibold">
                      {formatPrice(c.price, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono-num font-bold ${
                        c.selectedTimeframeChangePct === null
                          ? 'text-[#687386]'
                          : c.selectedTimeframeChangePct >= 0
                          ? 'text-[#16A36A]'
                          : 'text-[#E34D59]'
                      }`}
                    >
                      {c.selectedTimeframeChangePct === null
                        ? 'Insufficient history'
                        : formatPercent(c.selectedTimeframeChangePct)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono-num ${
                        (c.percentChange24h ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                      }`}
                    >
                      {formatPercent(c.percentChange24h)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono-num">
                      {formatCompactCurrency(c.marketCap, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono-num text-[#687386]">
                      {formatCompactCurrency(c.volume24h, currency, btcPriceUsd, ethPriceUsd)}
                    </td>
                    <td
                      className="px-4 py-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() =>
                            setAlertModalCoin({ id: c.id, symbol: c.symbol, name: c.name, price: c.price })
                          }
                          title="Create alert"
                          className="rounded p-1.5 text-[#687386] hover:bg-[#EAF1FF] hover:text-[#3861FB] dark:hover:bg-slate-800"
                        >
                          <Bell className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => activeList && toggleCoinWatchlist(c.id, activeList.id)}
                          title="Remove from watchlist"
                          className="rounded p-1.5 text-[#687386] hover:text-[#E34D59]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
