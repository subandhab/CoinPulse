import React, { useMemo, useState } from 'react';
import { Bookmark, ChevronDown, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { DEFAULT_SCANNER_FILTERS, useApp } from '../context/AppContext.tsx';
import type {
  AccelerationWindow,
  ScannerFilters,
  TimeframeKey,
  UnusualVolumeFilters,
  VolumeWindow,
} from '../types/market.ts';
import {
  ACCELERATION_WINDOWS,
  ALL_SECTORS,
  TIMEFRAME_OPTIONS,
  VOLUME_WINDOWS,
} from '../types/market.ts';

interface ScannerFilterPanelProps {
  mode: 'gainers' | 'losers' | 'markets';
  appliedFilters: ScannerFilters;
  onApply: (next: ScannerFilters) => void;
}

export const ScannerFilterPanel: React.FC<ScannerFilterPanelProps> = ({
  mode,
  appliedFilters,
  onApply,
}) => {
  const { presets, savePreset, deletePreset, capThresholds, setCapThresholds } = useApp();
  const [draft, setDraft] = useState<ScannerFilters>(appliedFilters);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showSectorPicker, setShowSectorPicker] = useState(false);
  const [showThresholds, setShowThresholds] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);

  // Sync draft if appliedFilters resets externally
  React.useEffect(() => {
    setDraft(appliedFilters);
  }, [appliedFilters]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (draft.rankMode !== 'top1000') count++;
    if (draft.timeframe !== '24h') count++;
    if (draft.sectors.length > 0) count++;
    if (draft.marketCapTier !== 'all') count++;
    if (draft.volumePreset !== 'all') count++;
    if (draft.changePreset !== 'all') count++;
    if (draft.minVolMcapRatio) count++;
    if (draft.minMarketPairs) count++;
    if (draft.excludeLowLiquidity) count++;
    if (draft.search.trim()) count++;
    if (draft.accelWindow && draft.accelWindow !== '15m') count++;
    if (draft.minAccelerationPp !== null && draft.minAccelerationPp !== undefined && draft.minAccelerationPp > 0) count++;
    if (draft.accelCategory && draft.accelCategory !== 'all') count++;
    if (draft.volumeWindow && draft.volumeWindow !== '1h') count++;
    if (draft.minVolumeRatio !== null && draft.minVolumeRatio !== undefined && draft.minVolumeRatio > 0) count++;
    if (draft.volumePatternFilter && draft.volumePatternFilter !== 'all') count++;
    if (draft.minEarlyScore !== null && draft.minEarlyScore !== undefined && draft.minEarlyScore > 0) count++;
    return count;
  }, [draft]);

  const toggleSector = (sector: string) => {
    setDraft((prev) => {
      const exists = prev.sectors.includes(sector);
      return {
        ...prev,
        sectors: exists ? prev.sectors.filter((s) => s !== sector) : [...prev.sectors, sector],
      };
    });
  };

  const handleReset = () => {
    const reset: ScannerFilters = {
      ...DEFAULT_SCANNER_FILTERS,
      sortBy: mode === 'losers' ? 'change_asc' : mode === 'gainers' ? 'change_desc' : 'rank_asc',
    };
    setDraft(reset);
    onApply(reset);
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    savePreset(presetName.trim(), mode, draft);
    setPresetName('');
    setSavingPreset(false);
  };

  const modePresets = presets.filter((p) => p.mode === mode || p.mode === 'gainers');

  return (
    <div className="rounded-xl border border-[#E5EAF2] bg-white p-4 dark:border-slate-800 dark:bg-[#111A2E]">
      {/* Primary Filter Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        {/* Filter 1: Coin Market Ranking */}
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#687386] dark:text-slate-400">
            Market Ranking
          </label>
          <select
            value={draft.rankMode}
            onChange={(e) =>
              setDraft((p) => ({ ...p, rankMode: e.target.value as ScannerFilters['rankMode'] }))
            }
            className="h-9 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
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
        </div>

        {/* Filter 2: Timeframe (24 Exact Options) */}
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#687386] dark:text-slate-400">
            Timeframe
          </label>
          <select
            value={draft.timeframe}
            onChange={(e) => setDraft((p) => ({ ...p, timeframe: e.target.value as TimeframeKey }))}
            className="h-9 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            {(['Minutes', 'Hours', 'Days', 'Weeks'] as const).map((group) => (
              <optgroup key={group} label={group}>
                {TIMEFRAME_OPTIONS.filter((t) => t.group === group).map((tf) => (
                  <option key={tf.key} value={tf.key}>
                    {tf.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        {/* Filter 3: Multi-Select Sectors */}
        <div className="relative">
          <label className="mb-1 block text-[11px] font-semibold text-[#687386] dark:text-slate-400">
            Sectors ({draft.sectors.length || 'All'})
          </label>
          <button
            type="button"
            onClick={() => setShowSectorPicker((v) => !v)}
            className="flex h-9 w-full items-center justify-between rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <span className="truncate">
              {draft.sectors.length === 0
                ? 'All 23 Sectors'
                : draft.sectors.length === 1
                ? draft.sectors[0]
                : `${draft.sectors.length} sectors selected`}
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#687386]" />
          </button>

          {showSectorPicker && (
            <div className="absolute left-0 right-0 top-16 z-30 max-h-72 overflow-y-auto rounded-xl border border-[#E5EAF2] bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-[#111A2E]">
              <div className="mb-1.5 flex items-center justify-between px-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, sectors: [...ALL_SECTORS] }))}
                  className="font-semibold text-[#3861FB] hover:underline"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, sectors: [] }))}
                  className="text-[#687386] hover:text-[#14213D] dark:text-slate-400"
                >
                  Clear
                </button>
              </div>
              <div className="space-y-0.5">
                {ALL_SECTORS.map((sec) => {
                  const checked = draft.sectors.includes(sec);
                  return (
                    <label
                      key={sec}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-[#F5F8FC] dark:hover:bg-slate-800"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSector(sec)}
                        className="rounded border-slate-300 text-[#3861FB] focus:ring-[#3861FB]"
                      />
                      <span className="text-[#14213D] dark:text-slate-200">{sec}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Filter 4: Market Capitalization */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-[11px] font-semibold text-[#687386] dark:text-slate-400">
              Market Cap
            </label>
            <button
              type="button"
              onClick={() => setShowThresholds((v) => !v)}
              className="text-[10px] font-medium text-[#3861FB] hover:underline"
            >
              Thresholds
            </button>
          </div>
          <select
            value={draft.marketCapTier}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                marketCapTier: e.target.value as ScannerFilters['marketCapTier'],
              }))
            }
            className="h-9 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="all">All Market Caps</option>
            <option value="micro">Micro Cap (&lt; ${(capThresholds.microMax / 1e6).toFixed(0)}M)</option>
            <option value="small">
              Small Cap (${(capThresholds.microMax / 1e6).toFixed(0)}M–${(capThresholds.smallMax / 1e6).toFixed(0)}M)
            </option>
            <option value="mid">
              Mid Cap (${(capThresholds.smallMax / 1e6).toFixed(0)}M–${(capThresholds.midMax / 1e9).toFixed(0)}B)
            </option>
            <option value="large">Large Cap (&ge; ${(capThresholds.midMax / 1e9).toFixed(0)}B)</option>
            <option value="custom">Custom Cap Range</option>
          </select>
        </div>

        {/* Filter 5: Trading Volume */}
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#687386] dark:text-slate-400">
            24h Volume
          </label>
          <select
            value={draft.volumePreset}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                volumePreset: e.target.value as ScannerFilters['volumePreset'],
              }))
            }
            className="h-9 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="all">All Volumes</option>
            <option value="100k">Above $100K</option>
            <option value="500k">Above $500K</option>
            <option value="1m">Above $1M</option>
            <option value="5m">Above $5M</option>
            <option value="10m">Above $10M</option>
            <option value="50m">Above $50M</option>
            <option value="100m">Above $100M</option>
            <option value="custom">Custom Volume Range</option>
          </select>
        </div>

        {/* Filter 6: Minimum Price Change */}
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#687386] dark:text-slate-400">
            {mode === 'losers' ? 'Min Price Drop (%)' : 'Min Price Change (%)'}
          </label>
          <select
            value={draft.changePreset}
            onChange={(e) =>
              setDraft((p) => ({
                ...p,
                changePreset: e.target.value as ScannerFilters['changePreset'],
              }))
            }
            className="h-9 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="all">Any Change</option>
            <option value="1">{mode === 'losers' ? 'Below -1%' : 'Above +1%'}</option>
            <option value="2">{mode === 'losers' ? 'Below -2%' : 'Above +2%'}</option>
            <option value="3">{mode === 'losers' ? 'Below -3%' : 'Above +3%'}</option>
            <option value="5">{mode === 'losers' ? 'Below -5%' : 'Above +5%'}</option>
            <option value="10">{mode === 'losers' ? 'Below -10%' : 'Above +10%'}</option>
            <option value="custom">Custom % Range</option>
          </select>
        </div>
      </div>

      {/* Custom Sub-Inputs when Custom options selected */}
      {(draft.rankMode === 'custom' ||
        draft.marketCapTier === 'custom' ||
        draft.volumePreset === 'custom' ||
        draft.changePreset === 'custom' ||
        showThresholds) && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border-t border-[#E5EAF2] pt-3 dark:border-slate-800">
          {draft.rankMode === 'custom' && (
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <label className="mb-1 block text-[11px] text-[#687386]">Start Rank</label>
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={draft.rankMin}
                  onChange={(e) => setDraft((p) => ({ ...p, rankMin: Number(e.target.value) || 1 }))}
                  className="h-8 w-full rounded-lg border border-[#E5EAF2] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="flex-1">
                <label className="mb-1 block text-[11px] text-[#687386]">End Rank</label>
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={draft.rankMax}
                  onChange={(e) => setDraft((p) => ({ ...p, rankMax: Number(e.target.value) || 1000 }))}
                  className="h-8 w-full rounded-lg border border-[#E5EAF2] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          )}

          {draft.marketCapTier === 'custom' && (
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <label className="mb-1 block text-[11px] text-[#687386]">Min Cap ($)</label>
                <input
                  type="number"
                  placeholder="1000000"
                  value={draft.marketCapMin ?? ''}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      marketCapMin: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-[#E5EAF2] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="flex-1">
                <label className="mb-1 block text-[11px] text-[#687386]">Max Cap ($)</label>
                <input
                  type="number"
                  placeholder="500000000"
                  value={draft.marketCapMax ?? ''}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      marketCapMax: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-[#E5EAF2] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          )}

          {draft.volumePreset === 'custom' && (
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <label className="mb-1 block text-[11px] text-[#687386]">Min Vol ($)</label>
                <input
                  type="number"
                  placeholder="500000"
                  value={draft.volumeMin ?? ''}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      volumeMin: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-[#E5EAF2] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="flex-1">
                <label className="mb-1 block text-[11px] text-[#687386]">Max Vol ($)</label>
                <input
                  type="number"
                  placeholder="1000000000"
                  value={draft.volumeMax ?? ''}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      volumeMax: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-[#E5EAF2] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          )}

          {draft.changePreset === 'custom' && (
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <label className="mb-1 block text-[11px] text-[#687386]">Min % Change</label>
                <input
                  type="number"
                  step="0.1"
                  placeholder={mode === 'losers' ? '-50' : '2'}
                  value={draft.changeMin ?? ''}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      changeMin: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-[#E5EAF2] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="flex-1">
                <label className="mb-1 block text-[11px] text-[#687386]">Max % Change</label>
                <input
                  type="number"
                  step="0.1"
                  placeholder={mode === 'losers' ? '-2' : '100'}
                  value={draft.changeMax ?? ''}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      changeMax: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-[#E5EAF2] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          )}

          {showThresholds && (
            <div className="sm:col-span-2 lg:col-span-4 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] p-3 dark:border-slate-700 dark:bg-slate-900">
              <div className="text-xs font-semibold text-[#14213D] dark:text-white mb-2">
                Configurable Market Cap Tier Thresholds (USD)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] text-[#687386]">Micro Cap Max ($)</label>
                  <input
                    type="number"
                    value={capThresholds.microMax}
                    onChange={(e) =>
                      setCapThresholds({ ...capThresholds, microMax: Number(e.target.value) || 50_000_000 })
                    }
                    className="mt-1 h-8 w-full rounded border border-[#E5EAF2] bg-white px-2 font-mono-num dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#687386]">Small Cap Max ($)</label>
                  <input
                    type="number"
                    value={capThresholds.smallMax}
                    onChange={(e) =>
                      setCapThresholds({ ...capThresholds, smallMax: Number(e.target.value) || 500_000_000 })
                    }
                    className="mt-1 h-8 w-full rounded border border-[#E5EAF2] bg-white px-2 font-mono-num dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#687386]">Mid Cap Max ($)</label>
                  <input
                    type="number"
                    value={capThresholds.midMax}
                    onChange={(e) =>
                      setCapThresholds({ ...capThresholds, midMax: Number(e.target.value) || 10_000_000_000 })
                    }
                    className="mt-1 h-8 w-full rounded border border-[#E5EAF2] bg-white px-2 font-mono-num dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Additional Liquidity & Exclusion Filters (Filter 7 & 8) */}
      {showAdvanced && (
        <div className="mt-3 border-t border-[#E5EAF2] pt-3 dark:border-slate-800">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
            <div>
              <label className="mb-1 block text-[11px] text-[#687386]">Min Market Cap ($)</label>
              <input
                type="number"
                placeholder="e.g. 10000000"
                value={draft.marketCapMin ?? ''}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    marketCapMin: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="h-8 w-full rounded-lg border border-[#E5EAF2] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#687386]">Min 24h Volume ($)</label>
              <input
                type="number"
                placeholder="e.g. 1000000"
                value={draft.volumeMin ?? ''}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    volumeMin: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="h-8 w-full rounded-lg border border-[#E5EAF2] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#687386]">Min Vol / Cap Ratio</label>
              <input
                type="number"
                step="0.01"
                placeholder="e.g. 0.05"
                value={draft.minVolMcapRatio ?? ''}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    minVolMcapRatio: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="h-8 w-full rounded-lg border border-[#E5EAF2] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#687386]">Min Active Market Pairs</label>
              <input
                type="number"
                placeholder="e.g. 20"
                value={draft.minMarketPairs ?? ''}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    minMarketPairs: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="h-8 w-full rounded-lg border border-[#E5EAF2] px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-[#14213D] dark:text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.excludeStablecoins}
                onChange={(e) => setDraft((p) => ({ ...p, excludeStablecoins: e.target.checked }))}
              />
              Exclude Stablecoins
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.excludeWrapped}
                onChange={(e) => setDraft((p) => ({ ...p, excludeWrapped: e.target.checked }))}
              />
              Exclude Wrapped Tokens
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.excludeInactive}
                onChange={(e) => setDraft((p) => ({ ...p, excludeInactive: e.target.checked }))}
              />
              Exclude Inactive Assets
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.excludeLowLiquidity}
                onChange={(e) => setDraft((p) => ({ ...p, excludeLowLiquidity: e.target.checked }))}
              />
              Exclude Low-Liquidity Assets
            </label>
          </div>
        </div>
      )}

      {/* Momentum Acceleration Controls (Gainers & Losers) */}
      {(mode === 'gainers' || mode === 'losers') && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-[#E5EAF2] pt-3 dark:border-slate-800">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386] dark:text-slate-400">
              Acceleration Window (UTC)
            </label>
            <select
              value={draft.accelWindow || '15m'}
              onChange={(e) => {
                const next: ScannerFilters = {
                  ...draft,
                  accelWindow: e.target.value as AccelerationWindow,
                };
                setDraft(next);
                onApply(next);
              }}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {ACCELERATION_WINDOWS.map((w) => (
                <option key={w.key} value={w.key}>
                  Consecutive {w.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386] dark:text-slate-400">
              Min Acceleration Threshold (pp)
            </label>
            <select
              value={draft.minAccelerationPp ?? ''}
              onChange={(e) => {
                const next: ScannerFilters = {
                  ...draft,
                  minAccelerationPp: e.target.value ? Number(e.target.value) : null,
                };
                setDraft(next);
                onApply(next);
              }}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-mono-num text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">Any Acceleration</option>
              <option value="0.25">{mode === 'losers' ? '≤ -0.25 pp' : '≥ +0.25 pp'}</option>
              <option value="0.5">{mode === 'losers' ? '≤ -0.50 pp' : '≥ +0.50 pp'}</option>
              <option value="1">{mode === 'losers' ? '≤ -1.00 pp' : '≥ +1.00 pp'}</option>
              <option value="2">{mode === 'losers' ? '≤ -2.00 pp' : '≥ +2.00 pp'}</option>
              <option value="5">{mode === 'losers' ? '≤ -5.00 pp' : '≥ +5.00 pp'}</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386] dark:text-slate-400">
              Acceleration Category
            </label>
            <select
              value={draft.accelCategory || 'all'}
              onChange={(e) => {
                const next: ScannerFilters = {
                  ...draft,
                  accelCategory: e.target.value as ScannerFilters['accelCategory'],
                };
                setDraft(next);
                onApply(next);
              }}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="all">All Categories</option>
              {mode === 'gainers' ? (
                <>
                  <option value="strong_bullish">Strong Bullish Acceleration</option>
                  <option value="early_bullish">Early Bullish Acceleration</option>
                </>
              ) : (
                <>
                  <option value="strong_bearish">Strong Bearish Acceleration</option>
                  <option value="early_bearish">Early Bearish Acceleration</option>
                </>
              )}
            </select>
          </div>
        </div>
      )}

      {/* Unusual Volume Controls (Gainers & Losers) */}
      {(mode === 'gainers' || mode === 'losers') && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-[#E5EAF2] pt-3 dark:border-slate-800">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386] dark:text-slate-400">
              Volume Comparison Window
            </label>
            <select
              value={draft.volumeWindow || '1h'}
              onChange={(e) => {
                const next: ScannerFilters = {
                  ...draft,
                  volumeWindow: e.target.value as VolumeWindow,
                };
                setDraft(next);
                onApply(next);
              }}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {VOLUME_WINDOWS.map((w) => (
                <option key={w.key} value={w.key}>
                  Comparable {w.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386] dark:text-slate-400">
              Min Volume Ratio (vs Baseline)
            </label>
            <select
              value={draft.minVolumeRatio ?? ''}
              onChange={(e) => {
                const next: ScannerFilters = {
                  ...draft,
                  minVolumeRatio: e.target.value ? Number(e.target.value) : null,
                };
                setDraft(next);
                onApply(next);
              }}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-mono-num text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">Any Volume Ratio</option>
              <option value="1.5">≥ 1.5x (Elevated Volume)</option>
              <option value="2">≥ 2.0x (High Volume)</option>
              <option value="3">≥ 3.0x (Unusual Volume)</option>
              <option value="5">≥ 5.0x (Extreme Volume)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#687386] dark:text-slate-400">
              Price-Volume Pattern
            </label>
            <select
              value={draft.volumePatternFilter || 'all'}
              onChange={(e) => {
                const next: ScannerFilters = {
                  ...draft,
                  volumePatternFilter: e.target.value as UnusualVolumeFilters['patternFilter'],
                };
                setDraft(next);
                onApply(next);
              }}
              className="h-8 w-full rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-medium text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="all">All Volume Patterns</option>
              {mode === 'gainers' ? (
                <option value="bullish_expansion">Bullish Volume Expansion</option>
              ) : (
                <option value="bearish_expansion">Bearish Volume Expansion</option>
              )}
              <option value="positive_divergence">Positive Volume Divergence</option>
              <option value="extreme_volume">Extreme Volume (≥ 5x)</option>
              <option value="weakening_volume">Weakening Volume</option>
            </select>
          </div>

          <div className="sm:col-span-3 flex flex-wrap items-center gap-3 pt-1">
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold text-[#687386] dark:text-slate-400 whitespace-nowrap">
                Min Early Momentum Score ({mode === 'losers' ? 'Bearish' : 'Bullish'}):
              </label>
              <select
                value={draft.minEarlyScore ?? ''}
                onChange={(e) => {
                  const next: ScannerFilters = {
                    ...draft,
                    minEarlyScore: e.target.value ? Number(e.target.value) : null,
                  };
                  setDraft(next);
                  onApply(next);
                }}
                className="h-8 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs font-mono-num text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="">Any Early Score</option>
                <option value="40">≥ 40</option>
                <option value="50">≥ 50 (Emerging)</option>
                <option value="60">≥ 60</option>
                <option value="72">≥ 72 (Strong Developing)</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Filter Controls Bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF2] pt-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={draft.search}
            onChange={(e) => setDraft((p) => ({ ...p, search: e.target.value }))}
            placeholder="Filter by coin or symbol..."
            className="h-8 w-44 rounded-lg border border-[#E5EAF2] bg-[#F5F8FC] px-2.5 text-xs text-[#14213D] focus:border-[#3861FB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />

          <select
            value={draft.sortBy}
            onChange={(e) => {
              const next = { ...draft, sortBy: e.target.value as ScannerFilters['sortBy'] };
              setDraft(next);
              onApply(next);
            }}
            className="h-8 rounded-lg border border-[#E5EAF2] bg-white px-2.5 text-xs font-medium text-[#14213D] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="change_desc">Sort: Highest % Gain</option>
            <option value="change_asc">Sort: Largest % Drop</option>
            <option value="accel_desc">Sort: Highest Bullish Acceleration</option>
            <option value="accel_asc">Sort: Highest Bearish Acceleration</option>
            <option value="vol_ratio_desc">Sort: Highest Volume Ratio</option>
            <option value="volume_desc">Sort: Highest 24h Volume</option>
            <option value="market_cap_desc">Sort: Highest Market Cap</option>
            <option value="vol_mcap_desc">Sort: Highest Vol/Cap Ratio</option>
            <option value="bullish_desc">Sort: Bullish Momentum Score</option>
            <option value="bearish_desc">Sort: Bearish Momentum Score</option>
            <option value="early_bullish_desc">Sort: Early Bullish Score</option>
            <option value="early_bearish_desc">Sort: Early Bearish Score</option>
            <option value="rank_asc">Sort: Market Cap Rank</option>
          </select>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-3 text-xs font-medium text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#3861FB]" />
            Liquidity & Exclusions
          </button>

          <span className="text-xs text-[#687386] dark:text-slate-400">
            Active Filters: <strong className="font-mono-num text-[#14213D] dark:text-white">{activeFilterCount}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {modePresets.length > 0 && (
            <div className="flex items-center gap-1">
              <select
                defaultValue=""
                onChange={(e) => {
                  const found = modePresets.find((p) => p.id === e.target.value);
                  if (found) {
                    setDraft(found.filters);
                    onApply(found.filters);
                  }
                }}
                className="h-8 rounded-lg border border-[#E5EAF2] bg-white px-2 text-xs text-[#687386] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <option value="" disabled>
                  Load Preset ({modePresets.length})
                </option>
                {modePresets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              {modePresets.length > 0 && (
                <button
                  type="button"
                  onClick={() => deletePreset(modePresets[0].id)}
                  title="Delete latest preset"
                  className="rounded p-1.5 text-[#687386] hover:text-[#E34D59]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {savingPreset ? (
            <form onSubmit={handleSavePreset} className="flex items-center gap-1">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Preset name..."
                className="h-8 w-32 rounded-lg border border-[#E5EAF2] px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                autoFocus
              />
              <button
                type="submit"
                className="h-8 rounded-lg bg-[#3861FB] px-2.5 text-xs font-semibold text-white"
              >
                Save
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setSavingPreset(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-white px-3 text-xs font-medium text-[#14213D] hover:border-[#3861FB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Save Preset
            </button>
          )}

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E5EAF2] bg-white px-3 text-xs font-medium text-[#687386] hover:text-[#14213D] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>

          <button
            type="button"
            onClick={() => {
              setShowSectorPicker(false);
              onApply(draft);
            }}
            className="inline-flex h-8 items-center rounded-lg bg-[#3861FB] px-4 text-xs font-semibold text-white hover:bg-[#2950E8] whitespace-nowrap"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>
  );
};
