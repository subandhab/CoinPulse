import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  ChevronDown,
  Compass,
  Info,
  Layers,
  LayoutDashboard,
  Menu,
  Moon,
  Search,
  Star,
  Sun,
  TrendingDown,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import { useApp, type PageRoute } from '../context/AppContext.tsx';
import type { CoinMarketItem, CurrencyCode } from '../types/market.ts';
import { formatPrice } from '../utils/format.ts';
import { safeReadJson } from '../utils/api.ts';
import { AuthModal, QuickAlertModal } from './AuthModal.tsx';
import { CoinLogo } from './CoinLogo.tsx';

const NAV_ITEMS: Array<{ id: PageRoute; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'early-momentum', label: 'Early Momentum', icon: Compass },
  { id: 'markets', label: 'Markets', icon: BarChart3 },
  { id: 'gainers', label: 'Gainers', icon: TrendingUp },
  { id: 'losers', label: 'Losers', icon: TrendingDown },
  { id: 'sectors', label: 'Sectors', icon: Layers },
  { id: 'watchlist', label: 'Watchlist', icon: Star },
  { id: 'alerts', label: 'Alerts', icon: Bell },
  { id: 'about', label: 'Methodology', icon: Info },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    page,
    navigate,
    theme,
    toggleTheme,
    currency,
    setCurrency,
    provider,
    btcPriceUsd,
    ethPriceUsd,
    systemStatus,
    watchlists,
    triggeredAlerts,
    user,
    setAuthModalOpen,
    toastMessage,
  } = useApp();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<CoinMarketItem[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const unreadAlertsCount = triggeredAlerts.filter((a) => !a.read).length;
  const totalWatchlistCount = new Set(watchlists.flatMap((w) => w.coinIds)).size;

  // Close search dropdown on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Debounced global search
  useEffect(() => {
    if (!searchOpen || !systemStatus?.feedConfigured) {
      if (!systemStatus?.feedConfigured) setSearchResults([]);
      return;
    }
    const handle = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(searchQuery)}&provider=${provider}`
        );
        if (res.ok) {
          const data = await safeReadJson<{ results: CoinMarketItem[] }>(res);
          setSearchResults(data.results || []);
        }
      } catch {
        // Ignore transient search errors
      }
    }, 140);
    return () => clearTimeout(handle);
  }, [searchQuery, searchOpen, provider, systemStatus?.feedConfigured]);

  const statusMeta = (() => {
    const st = systemStatus?.status || 'disconnected';
    switch (st) {
      case 'connected':
        return { label: 'Live Feed', color: 'text-[#16A36A] dark:text-emerald-400' };
      case 'cached':
        return { label: 'Cached', color: 'text-[#3861FB] dark:text-blue-400' };
      case 'updating':
        return { label: 'Updating', color: 'text-[#3861FB] dark:text-blue-400' };
      case 'delayed':
        return { label: 'Delayed', color: 'text-amber-600 dark:text-amber-400' };
      case 'disconnected':
      default:
        return { label: 'Offline', color: 'text-[#E34D59] dark:text-rose-400' };
    }
  })();

  const handleNavClick = (id: PageRoute) => {
    navigate(id);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F8FC] text-[#14213D] dark:bg-[#0B1220] dark:text-slate-100">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 h-16 border-b border-[#E5EAF2] bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0F172A]/95">
        <div className="flex h-full items-center justify-between gap-4 px-4 lg:px-6">
          {/* Left: Hamburger + Brand Logo */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setSidebarOpen((v) => !v)}
              className="inline-flex lg:hidden items-center justify-center rounded-lg p-1.5 text-[#687386] hover:bg-[#F5F8FC] hover:text-[#14213D] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Toggle navigation"
            >
              {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <button
              onClick={() => navigate('dashboard')}
              className="flex items-center text-left shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3861FB] dark:bg-white dark:px-2 dark:py-0.5"
              aria-label="CoinPulse Dashboard"
            >
              <img
                src="/assets/aistudio/d6ee9e94-1d9e-4242-a8d2-0393005f1ccc_072b3330.png"
                alt="CoinPulse — Find the Momentum. Discover Your Next Trade."
                className="h-11 sm:h-12 w-auto object-contain select-none"
              />
            </button>
          </div>

          {/* Center: Global Coin Search */}
          <div ref={searchRef} className="relative flex-1 max-w-md hidden sm:block">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687386] dark:text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search coin name or symbol..."
                className="h-9 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] pl-9 pr-3 text-sm text-[#14213D] placeholder:text-[#687386] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-400 dark:focus:bg-slate-900"
              />
            </div>

            {searchOpen && (
              <div className="absolute left-0 right-0 top-11 z-50 max-h-96 overflow-y-auto rounded-xl border border-[#E5EAF2] bg-white py-1.5 shadow-xl dark:border-slate-800 dark:bg-[#111A2E]">
                <div className="px-3 py-1 text-[11px] font-medium text-[#687386] dark:text-slate-400">
                  {searchQuery ? 'Matching Cryptocurrencies' : 'Top Market Leaders'}
                </div>
                {searchResults.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-[#687386] dark:text-slate-400">
                    No matching cryptocurrency found
                  </div>
                ) : (
                  searchResults.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery('');
                        navigate('coin', { coinId: c.id });
                      }}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-[#F5F8FC] dark:hover:bg-slate-800/70"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CoinLogo logo={c.logo} symbol={c.symbol} name={c.name} size={24} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-sm font-medium text-[#14213D] dark:text-white truncate">
                            <span className="truncate">{c.name}</span>
                            <span className="text-xs font-semibold text-[#687386] dark:text-slate-400">
                              {c.symbol}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#687386] dark:text-slate-400">
                            Rank #{c.rank} · {c.sector}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-xs font-semibold text-[#14213D] dark:text-white">
                          {formatPrice(c.price, currency, btcPriceUsd, ethPriceUsd)}
                        </div>
                        <div
                          className={`font-mono-num text-[11px] font-medium ${
                            (c.percentChange24h ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-[#E34D59]'
                          }`}
                        >
                          {(c.percentChange24h ?? 0) >= 0 ? '+' : ''}
                          {(c.percentChange24h ?? 0).toFixed(2)}%
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Right: Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Currency Selector */}
            <div className="relative">
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                aria-label="Display Currency"
                className="h-8 appearance-none rounded-lg border border-[#E5EAF2] bg-white pl-2.5 pr-7 text-xs font-semibold text-[#14213D] focus:border-[#3861FB] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="BTC">BTC (₿)</option>
                <option value="ETH">ETH (Ξ)</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#687386]" />
            </div>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5EAF2] bg-white text-[#687386] hover:text-[#14213D] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white"
              aria-label="Toggle Light/Dark Theme"
              title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            {/* User Account */}
            <button
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-2.5 text-xs font-semibold text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <User className="h-3.5 w-3.5 text-[#3861FB]" />
              <span className="hidden sm:inline">{user ? user.name : 'Account'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Body Wrapper: Sidebar + Main Viewport */}
      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-56 shrink-0 flex-col border-r border-[#E5EAF2] bg-white dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="p-3 space-y-1 flex-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = page === item.id || (page === 'coin' && item.id === 'markets');
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#EAF1FF] text-[#3861FB] font-semibold dark:bg-[#3861FB]/15 dark:text-blue-400'
                      : 'text-[#687386] hover:bg-[#F5F8FC] hover:text-[#14213D] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'watchlist' && totalWatchlistCount > 0 && (
                    <span className="font-mono-num text-xs text-[#687386] dark:text-slate-400">
                      {totalWatchlistCount}
                    </span>
                  )}
                  {item.id === 'alerts' && unreadAlertsCount > 0 && (
                    <span className="font-mono-num text-xs font-semibold text-[#E34D59]">
                      {unreadAlertsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="border-t border-[#E5EAF2] p-3 text-xs text-[#687386] dark:border-slate-800 dark:text-slate-400">
            <div className="font-semibold text-[#14213D] dark:text-slate-200">
              Snapshot Engine
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span>Stored points</span>
              <span className="font-mono-num font-medium text-[#14213D] dark:text-white">
                {(systemStatus?.snapshotStats?.totalSnapshots ?? 0).toLocaleString()}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between">
              <span>Data mode</span>
              <span className={`font-medium ${statusMeta.color}`}>{statusMeta.label}</span>
            </div>
          </div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setSidebarOpen(false)}
            />
            <aside className="relative z-10 flex w-64 flex-col bg-white p-4 shadow-xl dark:bg-[#0F172A]">
              <div className="mb-4 flex items-center justify-between border-b border-[#E5EAF2] pb-3 dark:border-slate-800">
                <div className="rounded-lg dark:bg-white dark:px-2 dark:py-0.5">
                  <img
                    src="/assets/aistudio/d6ee9e94-1d9e-4242-a8d2-0393005f1ccc_072b3330.png"
                    alt="CoinPulse"
                    className="h-10 w-auto object-contain"
                  />
                </div>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="rounded-lg p-1 text-[#687386]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mb-3 sm:hidden">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Search coins..."
                  className="h-9 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = page === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleNavClick(item.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium ${
                        active
                          ? 'bg-[#EAF1FF] text-[#3861FB] font-semibold dark:bg-[#3861FB]/15 dark:text-blue-400'
                          : 'text-[#687386] hover:bg-[#F5F8FC] dark:text-slate-400'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </span>
                    </button>
                  );
                })}
              </nav>
            </aside>
          </div>
        )}

        {/* Main Content Viewport */}
        <div className="flex-1 min-w-0 flex flex-col">
          <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
            {children}
          </main>

          {/* Footer with Required Trading Research Disclaimer */}
          <footer className="border-t border-[#E5EAF2] bg-white px-4 py-5 text-xs text-[#687386] dark:border-slate-800 dark:bg-[#0F172A] dark:text-slate-400 lg:px-6">
            <div className="max-w-[1600px] mx-auto flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <p className="max-w-4xl leading-relaxed">
                CoinPulse provides cryptocurrency market data and analytical indicators for informational and research purposes only. Market movements and momentum scores do not guarantee future performance. CoinPulse does not provide financial advice or execute trades. Always conduct your own research before making trading decisions.
              </p>
              <div className="flex items-center gap-4 shrink-0 whitespace-nowrap">
                <button onClick={() => navigate('about')} className="hover:text-[#3861FB]">
                  Methodology
                </button>
                <button
                  onClick={() => navigate('dashboard')}
                  className="inline-flex items-center rounded-md dark:bg-white dark:px-1.5 dark:py-0.5"
                  aria-label="CoinPulse"
                >
                  <img
                    src="/assets/aistudio/d6ee9e94-1d9e-4242-a8d2-0393005f1ccc_072b3330.png"
                    alt="CoinPulse"
                    className="h-7 w-auto object-contain"
                  />
                </button>
              </div>
            </div>
          </footer>
        </div>
      </div>

      {/* Modals & Toast */}
      <AuthModal />
      <QuickAlertModal />
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 rounded-lg border border-[#E5EAF2] bg-[#14213D] px-4 py-2.5 text-xs font-medium text-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
          {toastMessage}
        </div>
      )}
    </div>
  );
};
