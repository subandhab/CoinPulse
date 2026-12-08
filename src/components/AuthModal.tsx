import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { AlertConditionType, TimeframeKey } from '../types/market.ts';
import { TIMEFRAME_OPTIONS } from '../types/market.ts';

export const AuthModal: React.FC = () => {
  const { authModalOpen, setAuthModalOpen, login, register, user, logout } = useApp();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (tab === 'login') {
        await login(email, password);
      } else {
        await register(email, name, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-xl border border-[#E5EAF2] bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="flex items-center justify-between border-b border-[#E5EAF2] pb-4 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-[#14213D] dark:text-white">
              {user ? 'Account Profile' : 'CoinPulse Account'}
            </h2>
            <p className="text-xs text-[#687386] dark:text-slate-400">
              {user
                ? 'Your watchlists, alert rules, and filter presets are synced.'
                : 'Sign in to persist watchlists, filter presets, and alert rules across sessions.'}
            </p>
          </div>
          <button
            onClick={() => setAuthModalOpen(false)}
            className="rounded-lg p-1.5 text-[#687386] hover:bg-[#F5F8FC] dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {user ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="text-xs text-[#687386] dark:text-slate-400">Signed in as</div>
              <div className="mt-1 text-base font-semibold text-[#14213D] dark:text-white">{user.name}</div>
              <div className="text-sm text-[#687386] dark:text-slate-400">{user.email}</div>
            </div>
            <button
              onClick={() => {
                logout();
                setAuthModalOpen(false);
              }}
              className="w-full rounded-lg border border-[#E34D59] px-4 py-2.5 text-sm font-medium text-[#E34D59] hover:bg-[#E34D59]/10"
            >
              Sign Out
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#F5F8FC] p-1 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setTab('login')}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'login'
                    ? 'bg-white text-[#14213D] shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-[#687386] hover:text-[#14213D] dark:text-slate-400'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setTab('register')}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'register'
                    ? 'bg-white text-[#14213D] shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-[#687386] hover:text-[#14213D] dark:text-slate-400'
                }`}
              >
                Create Account
              </button>
            </div>

            {tab === 'register' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#14213D] dark:text-slate-300">
                  Display Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Trader"
                  className="w-full rounded-lg border border-[#E5EAF2] bg-white px-3 py-2 text-sm text-[#14213D] focus:border-[#3861FB] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#14213D] dark:text-slate-300">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="trader@example.com"
                className="w-full rounded-lg border border-[#E5EAF2] bg-white px-3 py-2 text-sm text-[#14213D] focus:border-[#3861FB] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#14213D] dark:text-slate-300">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full rounded-lg border border-[#E5EAF2] bg-white px-3 py-2 text-sm text-[#14213D] focus:border-[#3861FB] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-[#E34D59]/30 bg-[#E34D59]/10 px-3 py-2 text-xs text-[#E34D59]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-[#3861FB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#2950E8] disabled:opacity-60"
            >
              {busy ? 'Processing...' : tab === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export const QuickAlertModal: React.FC = () => {
  const { alertModalCoin, setAlertModalCoin, addAlertRule } = useApp();
  const [conditionType, setConditionType] = useState<AlertConditionType>('pct_above');
  const [threshold, setThreshold] = useState<string>('5');
  const [timeframe, setTimeframe] = useState<TimeframeKey>('24h');
  const [cooldownMinutes, setCooldownMinutes] = useState<number>(30);

  if (!alertModalCoin) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(threshold);
    if (!Number.isFinite(num)) return;
    addAlertRule({
      coinId: alertModalCoin.id,
      coinSymbol: alertModalCoin.symbol,
      coinName: alertModalCoin.name,
      conditionType,
      threshold: num,
      timeframe,
      enabled: true,
      cooldownMinutes,
    });
    setAlertModalCoin(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-xl border border-[#E5EAF2] bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#111A2E]">
        <div className="flex items-center justify-between border-b border-[#E5EAF2] pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-[#14213D] dark:text-white">
              Create Alert — {alertModalCoin.name} ({alertModalCoin.symbol})
            </h2>
            <p className="text-xs text-[#687386] dark:text-slate-400">
              Current price: ${alertModalCoin.price.toLocaleString()}
            </p>
          </div>
          <button
            onClick={() => setAlertModalCoin(null)}
            className="rounded-lg p-1.5 text-[#687386] hover:bg-[#F5F8FC] dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#14213D] dark:text-slate-300">
              Condition
            </label>
            <select
              value={conditionType}
              onChange={(e) => {
                const next = e.target.value as AlertConditionType;
                setConditionType(next);
                if (next === 'price_above' || next === 'price_below') {
                  setThreshold(String(Number((alertModalCoin.price * 1.05).toPrecision(5))));
                } else if (next === 'bullish_score_above' || next === 'bearish_score_above') {
                  setThreshold('75');
                } else if (next === 'volume_above') {
                  setThreshold('100000000');
                } else {
                  setThreshold('5');
                }
              }}
              className="w-full rounded-lg border border-[#E5EAF2] bg-white px-3 py-2 text-sm text-[#14213D] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="pct_above">Price increases above (%)</option>
              <option value="pct_below">Price decreases below (%)</option>
              <option value="price_above">Price crosses above ($ USD)</option>
              <option value="price_below">Price drops below ($ USD)</option>
              <option value="volume_above">24h Volume exceeds ($ USD)</option>
              <option value="bullish_score_above">Bullish Momentum Score exceeds</option>
              <option value="bearish_score_above">Bearish Momentum Score exceeds</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#14213D] dark:text-slate-300">
                Threshold
              </label>
              <input
                type="number"
                step="any"
                required
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className="w-full rounded-lg border border-[#E5EAF2] bg-white px-3 py-2 text-sm font-mono-num text-[#14213D] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#14213D] dark:text-slate-300">
                Timeframe
              </label>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as TimeframeKey)}
                className="w-full rounded-lg border border-[#E5EAF2] bg-white px-3 py-2 text-sm text-[#14213D] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {TIMEFRAME_OPTIONS.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#14213D] dark:text-slate-300">
              Duplicate Cooldown (minutes)
            </label>
            <input
              type="number"
              min={1}
              max={1440}
              value={cooldownMinutes}
              onChange={(e) => setCooldownMinutes(Number(e.target.value) || 30)}
              className="w-full rounded-lg border border-[#E5EAF2] bg-white px-3 py-2 text-sm font-mono-num text-[#14213D] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAlertModalCoin(null)}
              className="rounded-lg border border-[#E5EAF2] px-4 py-2 text-xs font-semibold text-[#687386] hover:bg-[#F5F8FC] dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#3861FB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2950E8]"
            >
              Create Alert
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
