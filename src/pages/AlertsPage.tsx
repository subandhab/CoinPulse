import React, { useEffect, useState } from 'react';
import { Bell, BellRing, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { AlertConditionType, CoinMarketItem, TimeframeKey } from '../types/market.ts';
import { TIMEFRAME_OPTIONS } from '../types/market.ts';
import { formatRelativeTime } from '../utils/format.ts';
import { fetchJson } from '../utils/api.ts';

const CONDITION_LABELS: Record<AlertConditionType, string> = {
  pct_above: 'Price increases above (%)',
  pct_below: 'Price decreases below (%)',
  price_above: 'Price crosses above ($)',
  price_below: 'Price drops below ($)',
  volume_above: '24h Volume exceeds ($)',
  bullish_score_above: 'Bullish Momentum Score >=',
  bearish_score_above: 'Bearish Momentum Score >=',
};

export const AlertsPage: React.FC = () => {
  const {
    provider,
    alerts,
    triggeredAlerts,
    addAlertRule,
    toggleAlertRule,
    deleteAlertRule,
    markAlertsRead,
    clearTriggeredAlerts,
    navigate,
    showToast,
    systemStatus,
  } = useApp();

  const [coins, setCoins] = useState<CoinMarketItem[]>([]);
  const [selectedCoinId, setSelectedCoinId] = useState<number>(1);
  const [conditionType, setConditionType] = useState<AlertConditionType>('pct_above');
  const [threshold, setThreshold] = useState<string>('5');
  const [timeframe, setTimeframe] = useState<TimeframeKey>('24h');
  const [cooldownMinutes, setCooldownMinutes] = useState<number>(30);
  const [notifPermission, setNotifPermission] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  useEffect(() => {
    if (!systemStatus?.feedConfigured) return;
    fetchJson<{ items?: CoinMarketItem[] }>(`/api/markets?provider=${provider}`)
      .then((d) => setCoins((d.items || []).slice(0, 100)))
      .catch(() => {});
  }, [provider, systemStatus?.feedConfigured]);

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    const res = await Notification.requestPermission();
    setNotifPermission(res);
    if (res === 'granted') {
      showToast('Browser notifications enabled');
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const coin = coins.find((c) => c.id === selectedCoinId) || {
      id: 1,
      symbol: 'BTC',
      name: 'Bitcoin',
    };
    const num = Number(threshold);
    if (!Number.isFinite(num)) return;

    addAlertRule({
      coinId: coin.id,
      coinSymbol: coin.symbol,
      coinName: coin.name,
      conditionType,
      threshold: num,
      timeframe,
      enabled: true,
      cooldownMinutes,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#14213D] dark:text-white">
            Alert Center
          </h1>
          <p className="text-sm text-[#687386] dark:text-slate-400">
            Automated price, percentage change, volume, and momentum score alerts with duplicate cooldown protection
          </p>
        </div>

        <div className="flex items-center gap-2">
          {notifPermission !== 'unsupported' && notifPermission !== 'granted' && (
            <button
              onClick={handleRequestNotifications}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3861FB] bg-[#EAF1FF] px-3 py-1.5 text-xs font-semibold text-[#3861FB] dark:bg-blue-950/50 dark:text-blue-300"
            >
              <BellRing className="h-3.5 w-3.5" />
              Enable Browser Notifications
            </button>
          )}
          {notifPermission === 'granted' && (
            <span className="text-xs font-medium text-[#16A36A]">
              Browser Notifications Active
            </span>
          )}
        </div>
      </div>

      {/* Create Alert Form */}
      <section className="rounded-xl border border-[#E5EAF2] bg-white p-5 dark:border-slate-800 dark:bg-[#111A2E]">
        <h2 className="text-base font-bold text-[#14213D] dark:text-white mb-4">
          Create New Market Alert
        </h2>

        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#687386]">Cryptocurrency</label>
            <select
              value={selectedCoinId}
              onChange={(e) => setSelectedCoinId(Number(e.target.value))}
              className="h-9 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {coins.map((c) => (
                <option key={c.id} value={c.id}>
                  #{c.rank} {c.name} ({c.symbol})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#687386]">Condition</label>
            <select
              value={conditionType}
              onChange={(e) => setConditionType(e.target.value as AlertConditionType)}
              className="h-9 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {(Object.keys(CONDITION_LABELS) as AlertConditionType[]).map((k) => (
                <option key={k} value={k}>
                  {CONDITION_LABELS[k]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#687386]">Threshold</label>
            <input
              type="number"
              step="any"
              required
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#687386]">Timeframe</label>
            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as TimeframeKey)}
              className="h-9 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {TIMEFRAME_OPTIONS.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#687386]">Cooldown (min)</label>
            <input
              type="number"
              min={1}
              max={1440}
              value={cooldownMinutes}
              onChange={(e) => setCooldownMinutes(Number(e.target.value) || 30)}
              className="h-9 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#3861FB] px-4 text-xs font-semibold text-white hover:bg-[#2950E8]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Alert
          </button>
        </form>
      </section>

      {/* Active Rules + Triggered History */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="border-b border-[#E5EAF2] px-5 py-3.5 dark:border-slate-800">
            <h2 className="text-base font-bold text-[#14213D] dark:text-white">
              Active Alert Rules ({alerts.length})
            </h2>
          </div>

          {alerts.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#687386]">
              No alert rules configured yet. Create one above or from any coin detail page.
            </div>
          ) : (
            <div className="divide-y divide-[#E5EAF2] dark:divide-slate-800">
              {alerts.map((rule) => (
                <div key={rule.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                  <div>
                    <button
                      onClick={() => navigate('coin', { coinId: rule.coinId })}
                      className="font-bold text-[#14213D] hover:text-[#3861FB] dark:text-white"
                    >
                      {rule.coinName} ({rule.coinSymbol})
                    </button>
                    <div className="mt-0.5 text-[#687386] dark:text-slate-400">
                      {CONDITION_LABELS[rule.conditionType]}:{' '}
                      <strong className="font-mono-num text-[#14213D] dark:text-slate-200">
                        {rule.threshold}
                      </strong>{' '}
                      · TF: {rule.timeframe} · Cooldown {rule.cooldownMinutes}m
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => toggleAlertRule(rule.id)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                        rule.enabled
                          ? 'bg-[#16A36A]/15 text-[#16A36A]'
                          : 'bg-[#F5F8FC] text-[#687386] dark:bg-slate-800'
                      }`}
                    >
                      {rule.enabled ? 'Active' : 'Paused'}
                    </button>
                    <button
                      onClick={() => deleteAlertRule(rule.id)}
                      className="rounded p-1 text-[#687386] hover:text-[#E34D59]"
                      aria-label="Delete alert"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E5EAF2] bg-white overflow-hidden dark:border-slate-800 dark:bg-[#111A2E]">
          <div className="flex items-center justify-between border-b border-[#E5EAF2] px-5 py-3.5 dark:border-slate-800">
            <h2 className="text-base font-bold text-[#14213D] dark:text-white">
              Triggered Alerts ({triggeredAlerts.length})
            </h2>
            {triggeredAlerts.length > 0 && (
              <div className="flex items-center gap-3 text-xs">
                <button onClick={markAlertsRead} className="text-[#3861FB] hover:underline">
                  Mark all read
                </button>
                <button onClick={clearTriggeredAlerts} className="text-[#687386] hover:text-[#E34D59]">
                  Clear
                </button>
              </div>
            )}
          </div>

          {triggeredAlerts.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#687386]">
              No triggered alerts yet. Active rules are evaluated continuously against live market updates.
            </div>
          ) : (
            <div className="divide-y divide-[#E5EAF2] max-h-96 overflow-y-auto dark:divide-slate-800">
              {triggeredAlerts.map((t) => (
                <button
                  key={t.id}
                  onClick={() => navigate('coin', { coinId: t.coinId })}
                  className="flex w-full items-start justify-between gap-3 px-5 py-3 text-left text-xs hover:bg-[#F5F8FC] dark:hover:bg-slate-800/40"
                >
                  <div className="flex items-start gap-2.5">
                    <Bell className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${t.read ? 'text-[#687386]' : 'text-[#3861FB]'}`} />
                    <div>
                      <div className="font-semibold text-[#14213D] dark:text-white">{t.message}</div>
                      <div className="mt-0.5 text-[11px] text-[#687386] dark:text-slate-400">
                        {formatRelativeTime(t.triggeredAt)} · {t.timeframe}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-[#E5EAF2] bg-[#F5F8FC] p-4 text-xs text-[#687386] dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
        Optional future integrations: Webhook delivery for Email and Telegram Bot alerts can be connected to the server-side alert evaluator when SMTP or Telegram Bot credentials are provisioned.
      </section>
    </div>
  );
};
