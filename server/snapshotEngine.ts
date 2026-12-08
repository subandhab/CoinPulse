import crypto from 'node:crypto';
import type {
  AccelerationFilters,
  AccelerationWindow,
  AlertRule,
  CoinCandlePoint,
  CoinDetailResponse,
  CoinMarketItem,
  ConnectionStatus,
  DataProvider,
  EarlyMomentumData,
  EarlyMomentumFilters,
  GlobalMetrics,
  MarketCapThresholds,
  MarketOverviewPoint,
  ScannerFilters,
  SectorSummary,
  TimeframeKey,
  TriggeredAlert,
  UnusualVolumeData,
  UnusualVolumeFilters,
  VolumeThresholds,
  VolumeWindow,
} from '../src/types/market.ts';
import { ALL_SECTORS, TIMEFRAME_OPTIONS, VOLUME_WINDOWS } from '../src/types/market.ts';
import { calculateCoinAcceleration } from './acceleration.ts';
import { cmcClient, type NormalizedRawCoin } from './cmcClient.ts';
import { calculateEarlyMomentum } from './earlyMomentum.ts';
import { calculateCoinPulseIntelligence, formatDataSourceLabel } from './intelligence.ts';
import { calculateMomentumScores } from './momentum.ts';
import { storage } from './storage.ts';
import { calculateCoinUnusualVolume, DEFAULT_VOLUME_THRESHOLDS } from './volumeDetector.ts';

const DEFAULT_THRESHOLDS: MarketCapThresholds = {
  microMax: 50_000_000,
  smallMax: 500_000_000,
  midMax: 10_000_000_000,
};

const ENRICHED_CACHE_TTL_MS = 20_000;

function getTimeframeMinutes(tf: TimeframeKey): number {
  return TIMEFRAME_OPTIONS.find((t) => t.key === tf)?.minutes ?? 1440;
}

class MarketEngine {
  private lastCollectionAt: string | null = null;
  private lastSnapshotAdded = 0;
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private latestStatus: ConnectionStatus = cmcClient.isConfigured() ? 'connected' : 'disconnected';
  private enrichedCache = new Map<
    string,
    {
      expiresAt: number;
      result: {
        coins: CoinMarketItem[];
        dataMode: 'live' | 'cached' | 'stale';
        source: 'coinmarketcap';
      };
    }
  >();

  public startCollector() {
    if (this.intervalHandle) return;
    const rawInterval = Number(process.env.SNAPSHOT_INTERVAL_MS || '60000');
    const intervalMs = Number.isFinite(rawInterval) && rawInterval >= 15_000 ? rawInterval : 60_000;

    // Run initial collection shortly after boot only when feed key is configured
    setTimeout(() => {
      if (!cmcClient.isConfigured()) return;
      void this.collectSnapshotsNow('coinmarketcap').catch((err) => {
        console.warn('Initial snapshot collection skipped:', err instanceof Error ? err.message : err);
      });
    }, 1000);

    this.intervalHandle = setInterval(() => {
      if (!cmcClient.isConfigured()) return;
      void this.collectSnapshotsNow('coinmarketcap').catch((err) => {
        console.warn('Scheduled snapshot collection error:', err instanceof Error ? err.message : err);
      });
    }, intervalMs);
  }

  public clearCalculationCache() {
    this.enrichedCache.clear();
  }

  public getStatus(_provider: DataProvider = 'coinmarketcap'): {
    status: ConnectionStatus;
    feedConfigured: boolean;
    lastCollectionAt: string | null;
    lastSnapshotAdded: number;
    snapshotStats: ReturnType<typeof storage.getSnapshotStats>;
  } {
    const feedConfigured = cmcClient.isConfigured();
    const status: ConnectionStatus = feedConfigured ? this.latestStatus : 'disconnected';
    return {
      status,
      feedConfigured,
      lastCollectionAt: this.lastCollectionAt,
      lastSnapshotAdded: this.lastSnapshotAdded,
      snapshotStats: storage.getSnapshotStats(),
    };
  }

  public async collectSnapshotsNow(provider: DataProvider = 'coinmarketcap'): Promise<{ added: number; total: number; source: string }> {
    const { rawCoins, source, dataMode } = await this.fetchRawMarket(provider);
    const nowIso = new Date().toISOString();
    const toInsert = rawCoins.map((c) => ({
      cmc_coin_id: c.id,
      symbol: c.symbol,
      price_usd: c.price,
      market_cap: c.marketCap,
      volume_24h: c.volume24h,
      timestamp: nowIso,
      data_source: source,
    }));

    const added = storage.insertSnapshots(toInsert);
    this.lastCollectionAt = nowIso;
    this.lastSnapshotAdded = added;
    this.enrichedCache.clear();
    this.latestStatus =
      dataMode === 'stale'
        ? 'delayed'
        : dataMode === 'cached'
        ? 'cached'
        : 'connected';

    // Evaluate anonymous alerts in background
    this.evaluateAllAlerts(rawCoins, source);

    return {
      added,
      total: storage.getSnapshotCount(source),
      source,
    };
  }

  private async fetchRawMarket(
    _provider: DataProvider
  ): Promise<{
    rawCoins: NormalizedRawCoin[];
    source: 'coinmarketcap';
    dataMode: 'live' | 'cached' | 'stale';
  }> {
    if (!cmcClient.isConfigured()) {
      this.latestStatus = 'disconnected';
      throw new Error(
        'Live market feed requires CMC_API_KEY to be configured in your server environment secrets.'
      );
    }

    try {
      const { coins, cacheStatus } = await cmcClient.getListingsLatest(500);
      const dataMode =
        cacheStatus === 'STALE' ? 'stale' : cacheStatus === 'HIT' ? 'cached' : 'live';
      this.latestStatus =
        dataMode === 'stale' ? 'delayed' : dataMode === 'cached' ? 'cached' : 'connected';
      return {
        rawCoins: coins,
        source: 'coinmarketcap',
        dataMode,
      };
    } catch (err) {
      console.error('Live market listings fetch failed:', err);
      this.latestStatus = 'disconnected';
      throw err;
    }
  }

  private computeTimeframeChange(
    coin: NormalizedRawCoin,
    source: 'coinmarketcap',
    timeframe: TimeframeKey
  ): {
    pct: number | null;
    abs: number | null;
    status: CoinMarketItem['selectedTimeframeStatus'];
    baselinePrice: number | null;
    baselineAt: string | null;
  } {
    const minutes = getTimeframeMinutes(timeframe);
    const nowMs = Date.now();
    const targetMs = nowMs - minutes * 60_000;
    // Tolerance: 25% of timeframe window, bounded between 2 minutes and 12 hours
    const toleranceMs = Math.min(12 * 3600_000, Math.max(2 * 60_000, minutes * 60_000 * 0.25));

    const snap = storage.findClosestSnapshot(source, coin.id, targetMs, toleranceMs);
    if (snap && snap.price_usd > 0) {
      const pct = ((coin.price - snap.price_usd) / snap.price_usd) * 100;
      const abs = coin.price - snap.price_usd;
      return {
        pct: Number(pct.toFixed(2)),
        abs,
        status: 'snapshot',
        baselinePrice: snap.price_usd,
        baselineAt: snap.timestamp,
      };
    }

    // Native CMC quotes are strictly allowed ONLY for their exact matching native timeframes (1h, 24h, 7d)
    if (timeframe === '1h' && coin.percentChange1h !== null) {
      const startPrice = coin.price / (1 + coin.percentChange1h / 100);
      return {
        pct: Number(coin.percentChange1h.toFixed(2)),
        abs: coin.price - startPrice,
        status: 'live_cmc',
        baselinePrice: startPrice,
        baselineAt: null,
      };
    }
    if (timeframe === '24h' && coin.percentChange24h !== null) {
      const startPrice = coin.price / (1 + coin.percentChange24h / 100);
      return {
        pct: Number(coin.percentChange24h.toFixed(2)),
        abs: coin.price - startPrice,
        status: 'live_cmc',
        baselinePrice: startPrice,
        baselineAt: null,
      };
    }
    if (timeframe === '7d' && coin.percentChange7d !== null) {
      const startPrice = coin.price / (1 + coin.percentChange7d / 100);
      return {
        pct: Number(coin.percentChange7d.toFixed(2)),
        abs: coin.price - startPrice,
        status: 'live_cmc',
        baselinePrice: startPrice,
        baselineAt: null,
      };
    }

    // Never substitute 1h/24h for custom timeframes when historical snapshot is missing!
    const snapCount = storage.getSnapshotCount(source, coin.id);
    return {
      pct: null,
      abs: null,
      status: snapCount > 1 ? 'collecting_data' : 'insufficient_history',
      baselinePrice: null,
      baselineAt: null,
    };
  }

  public async getEnrichedCoins(
    provider: DataProvider = 'coinmarketcap',
    timeframe: TimeframeKey = '24h',
    accelWindow: AccelerationWindow = '15m',
    accelThresholdPp = 0.5,
    volumeWindow: VolumeWindow = '1h',
    volumeThresholds?: Partial<VolumeThresholds>,
    includeEarlyMomentum = true,
    earlyTimeframe: '5m' | '10m' | '15m' | '30m' | '1h' = '15m'
  ): Promise<{
    coins: CoinMarketItem[];
    dataMode: 'live' | 'cached' | 'stale';
    source: 'coinmarketcap';
  }> {
    const cacheKey = JSON.stringify([
      provider,
      timeframe,
      accelWindow,
      accelThresholdPp,
      volumeWindow,
      volumeThresholds || null,
      includeEarlyMomentum,
      earlyTimeframe,
      this.lastCollectionAt,
    ]);
    const now = Date.now();
    const cachedEntry = this.enrichedCache.get(cacheKey);
    if (cachedEntry && cachedEntry.expiresAt > now) {
      return cachedEntry.result;
    }

    const { rawCoins, source, dataMode } = await this.fetchRawMarket(provider);
    const lastCollMs = this.lastCollectionAt ? Date.parse(this.lastCollectionAt) : 0;
    if (rawCoins.length > 0 && (!Number.isFinite(lastCollMs) || now - lastCollMs >= 60_000)) {
      const nowIso = new Date().toISOString();
      const added = storage.insertSnapshots(
        rawCoins.map((c) => ({
          cmc_coin_id: c.id,
          symbol: c.symbol,
          price_usd: c.price,
          market_cap: c.marketCap,
          volume_24h: c.volume24h,
          timestamp: nowIso,
          data_source: source,
        }))
      );
      this.lastCollectionAt = nowIso;
      this.lastSnapshotAdded = added;
    }
    const tfMinutes = getTimeframeMinutes(timeframe);

    // Precompute market & sector 1h averages for relative performance analysis
    let marketAvg1h = 0;
    const sectorAvg1hMap = new Map<string, number>();
    if (includeEarlyMomentum && rawCoins.length > 0) {
      let mktSum = 0;
      let mktCnt = 0;
      const secSums = new Map<string, { sum: number; count: number }>();
      for (const rc of rawCoins) {
        if (rc.percentChange1h !== null && Number.isFinite(rc.percentChange1h)) {
          mktSum += rc.percentChange1h;
          mktCnt++;
          const cur = secSums.get(rc.sector) || { sum: 0, count: 0 };
          cur.sum += rc.percentChange1h;
          cur.count += 1;
          secSums.set(rc.sector, cur);
        }
      }
      marketAvg1h = mktCnt > 0 ? mktSum / mktCnt : 0;
      for (const [sec, agg] of secSums.entries()) {
        sectorAvg1hMap.set(sec, agg.count > 0 ? agg.sum / agg.count : marketAvg1h);
      }
    }

    const coins: CoinMarketItem[] = rawCoins.map((c) => {
      const tfRes = this.computeTimeframeChange(c, source, timeframe);
      const fiveMinRes = this.computeTimeframeChange(c, source, '5m');
      const volMcapRatio = c.marketCap > 0 ? Number((c.volume24h / c.marketCap).toFixed(4)) : 0;

      const momentum = calculateMomentumScores({
        selectedChangePct: tfRes.pct,
        percentChange1h: c.percentChange1h,
        percentChange24h: c.percentChange24h,
        percentChange7d: c.percentChange7d,
        volume24h: c.volume24h,
        marketCap: c.marketCap,
        volumeChange24h: c.volumeChange24h,
        timeframeMinutes: tfMinutes,
      });

      const acceleration = calculateCoinAcceleration({
        coinId: c.id,
        currentPrice: c.price,
        currentPriceUtc: c.lastUpdated,
        source,
        window: accelWindow,
        strongThresholdPp: accelThresholdPp,
      });

      const unusualVolume = calculateCoinUnusualVolume({
        coinId: c.id,
        currentPrice: c.price,
        currentVolume24h: c.volume24h,
        currentPriceUtc: c.lastUpdated,
        priceChange1h: c.percentChange1h,
        priceChange24h: c.percentChange24h,
        priceChange7d: c.percentChange7d,
        source,
        window: volumeWindow,
        thresholds: volumeThresholds,
      });

      let earlyMomentum: EarlyMomentumData | undefined;
      if (includeEarlyMomentum) {
        earlyMomentum = calculateEarlyMomentum({
          coinId: c.id,
          symbol: c.symbol,
          sector: c.sector,
          currentPrice: c.price,
          marketCap: c.marketCap,
          volume24h: c.volume24h,
          numMarketPairs: c.numMarketPairs,
          lastUpdated: c.lastUpdated,
          percentChange1h: c.percentChange1h,
          percentChange24h: c.percentChange24h,
          percentChange7d: c.percentChange7d,
          source,
          timeframe: earlyTimeframe,
          sectorAvgChange1h: sectorAvg1hMap.get(c.sector) ?? marketAvg1h,
          marketAvgChange1h: marketAvg1h,
          precomputedAccel: acceleration.window === earlyTimeframe ? acceleration : undefined,
          precomputedVolume: unusualVolume.window === earlyTimeframe ? unusualVolume : undefined,
        });
      }

      const intelligence = calculateCoinPulseIntelligence({
        priceChangePct: tfRes.pct,
        bullishScore: momentum.bullishScore,
        bearishScore: momentum.bearishScore,
        momentumStatus: momentum.momentumStatus,
        acceleration,
        unusualVolume,
        earlyMomentum,
        volumeMarketCapRatio: volMcapRatio,
        volume24h: c.volume24h,
        marketCap: c.marketCap,
        dataMode,
        source,
        timeframe,
        lastUpdatedUtc: c.lastUpdated,
      });

      return {
        ...c,
        volumeMarketCapRatio: volMcapRatio,
        percentChange5m: fiveMinRes.pct,
        selectedTimeframeChangePct: tfRes.pct,
        selectedTimeframeAbsChange: tfRes.abs,
        selectedTimeframeStatus: tfRes.status,
        selectedTimeframeBaselinePrice: tfRes.baselinePrice,
        selectedTimeframeBaselineAt: tfRes.baselineAt,
        bullishScore: momentum.bullishScore,
        bearishScore: momentum.bearishScore,
        momentumStatus: momentum.momentumStatus,
        momentumBreakdown: momentum.breakdown,
        acceleration,
        unusualVolume,
        earlyMomentum,
        intelligence,
      };
    });

    const result = { coins, dataMode, source };
    this.enrichedCache.set(cacheKey, {
      expiresAt: Date.now() + ENRICHED_CACHE_TTL_MS,
      result,
    });
    return result;
  }

  public filterAndSortCoins(
    coins: CoinMarketItem[],
    filters: Partial<ScannerFilters>,
    mode: 'markets' | 'gainers' | 'losers',
    thresholds: MarketCapThresholds = DEFAULT_THRESHOLDS
  ): CoinMarketItem[] {
    let result = coins.slice();

    // 1. Mode directional filter for Gainers / Losers
    if (mode === 'gainers') {
      result = result.filter(
        (c) => c.selectedTimeframeChangePct === null || c.selectedTimeframeChangePct > 0
      );
    } else if (mode === 'losers') {
      result = result.filter(
        (c) => c.selectedTimeframeChangePct === null || c.selectedTimeframeChangePct < 0
      );
    }

    // 2. Market Ranking Filter
    const rankMode = filters.rankMode || 'top1000';
    let minRank = 1;
    let maxRank = 1000;
    if (rankMode === 'custom') {
      minRank = Math.max(1, Number(filters.rankMin || 1));
      maxRank = Math.max(minRank, Number(filters.rankMax || 1000));
    } else {
      maxRank = Number(rankMode.replace('top', '')) || 1000;
    }
    result = result.filter((c) => c.rank >= minRank && c.rank <= maxRank);

    // 3. Search Filter
    if (filters.search && filters.search.trim().length > 0) {
      const q = filters.search.trim().toLowerCase();
      result = result.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.symbol.toLowerCase().includes(q) ||
          String(c.id) === q
      );
    }

    // 4. Multi-select Sectors Filter
    if (Array.isArray(filters.sectors) && filters.sectors.length > 0) {
      const wanted = new Set(filters.sectors);
      result = result.filter((c) => c.sectors.some((s) => wanted.has(s)) || wanted.has(c.sector));
    }

    // 5. Market Capitalization Filter (configurable thresholds)
    const capTier = filters.marketCapTier || 'all';
    if (capTier === 'micro') {
      result = result.filter((c) => c.marketCap < thresholds.microMax);
    } else if (capTier === 'small') {
      result = result.filter((c) => c.marketCap >= thresholds.microMax && c.marketCap < thresholds.smallMax);
    } else if (capTier === 'mid') {
      result = result.filter((c) => c.marketCap >= thresholds.smallMax && c.marketCap < thresholds.midMax);
    } else if (capTier === 'large') {
      result = result.filter((c) => c.marketCap >= thresholds.midMax);
    } else if (capTier === 'custom') {
      if (filters.marketCapMin !== null && filters.marketCapMin !== undefined) {
        result = result.filter((c) => c.marketCap >= filters.marketCapMin!);
      }
      if (filters.marketCapMax !== null && filters.marketCapMax !== undefined) {
        result = result.filter((c) => c.marketCap <= filters.marketCapMax!);
      }
    }

    // Also handle standalone min market cap from Additional Filters
    if (capTier !== 'custom' && filters.marketCapMin !== null && filters.marketCapMin !== undefined && filters.marketCapMin > 0) {
      result = result.filter((c) => c.marketCap >= filters.marketCapMin!);
    }

    // 6. Trading Volume Filter
    const volPresetMap: Record<string, number> = {
      '100k': 100_000,
      '500k': 500_000,
      '1m': 1_000_000,
      '5m': 5_000_000,
      '10m': 10_000_000,
      '50m': 50_000_000,
      '100m': 100_000_000,
    };
    const volPreset = filters.volumePreset || 'all';
    if (volPreset !== 'all' && volPreset !== 'custom' && volPresetMap[volPreset]) {
      result = result.filter((c) => c.volume24h >= volPresetMap[volPreset]);
    } else if (volPreset === 'custom') {
      if (filters.volumeMin !== null && filters.volumeMin !== undefined) {
        result = result.filter((c) => c.volume24h >= filters.volumeMin!);
      }
      if (filters.volumeMax !== null && filters.volumeMax !== undefined) {
        result = result.filter((c) => c.volume24h <= filters.volumeMax!);
      }
    }
    if (volPreset !== 'custom' && filters.volumeMin !== null && filters.volumeMin !== undefined && filters.volumeMin > 0) {
      result = result.filter((c) => c.volume24h >= filters.volumeMin!);
    }

    // 7. Percentage Change Filter
    const chPreset = filters.changePreset || 'all';
    if (chPreset !== 'all' && chPreset !== 'custom') {
      const mag = Number(chPreset);
      if (mode === 'losers') {
        result = result.filter((c) => c.selectedTimeframeChangePct !== null && c.selectedTimeframeChangePct <= -mag);
      } else {
        result = result.filter((c) => c.selectedTimeframeChangePct !== null && c.selectedTimeframeChangePct >= mag);
      }
    } else if (chPreset === 'custom') {
      if (filters.changeMin !== null && filters.changeMin !== undefined) {
        result = result.filter((c) => c.selectedTimeframeChangePct !== null && c.selectedTimeframeChangePct >= filters.changeMin!);
      }
      if (filters.changeMax !== null && filters.changeMax !== undefined) {
        result = result.filter((c) => c.selectedTimeframeChangePct !== null && c.selectedTimeframeChangePct <= filters.changeMax!);
      }
    }

    // 8. Liquidity & Additional Filters
    if (filters.minVolMcapRatio !== null && filters.minVolMcapRatio !== undefined && filters.minVolMcapRatio > 0) {
      result = result.filter((c) => c.volumeMarketCapRatio >= filters.minVolMcapRatio!);
    }
    if (filters.minMarketPairs !== null && filters.minMarketPairs !== undefined && filters.minMarketPairs > 0) {
      result = result.filter((c) => (c.numMarketPairs ?? 0) >= filters.minMarketPairs!);
    }
    if (filters.excludeStablecoins) {
      result = result.filter((c) => !c.isStablecoin);
    }
    if (filters.excludeWrapped) {
      result = result.filter((c) => !c.isWrapped);
    }
    if (filters.excludeInactive) {
      result = result.filter((c) => c.isActive);
    }
    if (filters.excludeLowLiquidity) {
      result = result.filter((c) => c.volume24h >= 500_000 && c.volumeMarketCapRatio >= 0.005);
    }

    // 8b. Acceleration Filters (optional on Gainers / Losers)
    if (filters.accelCategory && filters.accelCategory !== 'all') {
      const catMap: Record<string, string> = {
        strong_bullish: 'Strong Bullish Acceleration',
        early_bullish: 'Early Bullish Acceleration',
        strong_bearish: 'Strong Bearish Acceleration',
        early_bearish: 'Early Bearish Acceleration',
      };
      const wantedCat = catMap[filters.accelCategory];
      if (wantedCat) {
        result = result.filter((c) => c.acceleration?.category === wantedCat);
      }
    }
    if (filters.minAccelerationPp !== null && filters.minAccelerationPp !== undefined && filters.minAccelerationPp > 0) {
      const thr = filters.minAccelerationPp;
      result = result.filter((c) => {
        const acc = c.acceleration?.accelerationPp;
        if (acc === null || acc === undefined) return false;
        if (mode === 'losers') return acc <= -thr;
        if (mode === 'gainers') return acc >= thr;
        return Math.abs(acc) >= thr;
      });
    }

    // 8c. Unusual Volume Filters (optional on Gainers / Losers)
    if (filters.minVolumeRatio !== null && filters.minVolumeRatio !== undefined && filters.minVolumeRatio > 0) {
      result = result.filter(
        (c) =>
          c.unusualVolume?.status === 'valid' &&
          (c.unusualVolume.volumeRatio ?? 0) >= filters.minVolumeRatio!
      );
    }
    if (filters.volumePatternFilter && filters.volumePatternFilter !== 'all') {
      const pat = filters.volumePatternFilter;
      result = result.filter((c) => {
        const uv = c.unusualVolume;
        if (!uv || uv.status !== 'valid') return false;
        if (pat === 'bullish_expansion') return uv.patternClassification === 'Bullish Volume Expansion';
        if (pat === 'bearish_expansion') return uv.patternClassification === 'Bearish Volume Expansion';
        if (pat === 'positive_divergence') return uv.patternClassification === 'Positive Volume Divergence';
        if (pat === 'extreme_volume') return uv.detectionLevel === 'Extreme Volume';
        if (pat === 'weakening_volume') return uv.patternClassification === 'Weakening Volume';
        return true;
      });
    }

    // 8d. Early Momentum Score Filter
    if (filters.minEarlyScore !== null && filters.minEarlyScore !== undefined && filters.minEarlyScore > 0) {
      const minEarly = filters.minEarlyScore;
      result = result.filter((c) => {
        const em = c.earlyMomentum;
        if (!em || em.status !== 'valid') return false;
        if (mode === 'losers') return (em.earlyBearishScore ?? 0) >= minEarly;
        if (mode === 'gainers') return (em.earlyBullishScore ?? 0) >= minEarly;
        return Math.max(em.earlyBullishScore ?? 0, em.earlyBearishScore ?? 0) >= minEarly;
      });
    }

    // 9. Sorting (coins with null selectedTimeframeChangePct sink to the bottom when sorting by change/momentum)
    const sortBy = filters.sortBy || (mode === 'losers' ? 'change_asc' : mode === 'gainers' ? 'change_desc' : 'rank_asc');
    result.sort((a, b) => {
      switch (sortBy) {
        case 'change_desc': {
          const av = a.selectedTimeframeChangePct ?? -Infinity;
          const bv = b.selectedTimeframeChangePct ?? -Infinity;
          return bv - av;
        }
        case 'change_asc': {
          const av = a.selectedTimeframeChangePct ?? Infinity;
          const bv = b.selectedTimeframeChangePct ?? Infinity;
          return av - bv;
        }
        case 'volume_desc':
          return b.volume24h - a.volume24h;
        case 'vol_ratio_desc': {
          const av = a.unusualVolume?.volumeRatio ?? -1;
          const bv = b.unusualVolume?.volumeRatio ?? -1;
          return bv - av;
        }
        case 'market_cap_desc':
          return b.marketCap - a.marketCap;
        case 'vol_mcap_desc':
          return b.volumeMarketCapRatio - a.volumeMarketCapRatio;
        case 'bullish_desc':
          return (b.bullishScore ?? -1) - (a.bullishScore ?? -1);
        case 'bearish_desc':
          return (b.bearishScore ?? -1) - (a.bearishScore ?? -1);
        case 'early_bullish_desc':
          return (b.earlyMomentum?.earlyBullishScore ?? -1) - (a.earlyMomentum?.earlyBullishScore ?? -1);
        case 'early_bearish_desc':
          return (b.earlyMomentum?.earlyBearishScore ?? -1) - (a.earlyMomentum?.earlyBearishScore ?? -1);
        case 'accel_desc': {
          const av = a.acceleration?.accelerationPp ?? -Infinity;
          const bv = b.acceleration?.accelerationPp ?? -Infinity;
          return bv - av;
        }
        case 'accel_asc': {
          const av = a.acceleration?.accelerationPp ?? Infinity;
          const bv = b.acceleration?.accelerationPp ?? Infinity;
          return av - bv;
        }
        case 'rank_asc':
        default:
          return a.rank - b.rank;
      }
    });

    return result;
  }

  public async getAccelerationScanner(
    provider: DataProvider = 'coinmarketcap',
    filters: Partial<AccelerationFilters> = {}
  ) {
    const window: AccelerationWindow = filters.window || '15m';
    const threshold = Math.max(0.05, Number(filters.minAccelerationPp ?? 0.5));
    const { coins, dataMode, source } = await this.getEnrichedCoins(provider, '24h', window, threshold);

    // Exclude stablecoins & wrapped tokens by default from momentum acceleration scanner
    let filtered = coins.filter((c) => !c.isStablecoin && !c.isWrapped && c.isActive);

    // Rank filter
    const rankMode = filters.rankMode || 'top500';
    let minRank = 1;
    let maxRank = 500;
    if (rankMode === 'custom') {
      minRank = Math.max(1, Number(filters.rankMin || 1));
      maxRank = Math.max(minRank, Number(filters.rankMax || 1000));
    } else {
      maxRank = Number(rankMode.replace('top', '')) || 1000;
    }
    filtered = filtered.filter((c) => c.rank >= minRank && c.rank <= maxRank);

    if (filters.sector) {
      filtered = filtered.filter(
        (c) => c.sector === filters.sector || c.sectors.includes(filters.sector!)
      );
    }
    if (filters.minMarketCap && filters.minMarketCap > 0) {
      filtered = filtered.filter((c) => c.marketCap >= filters.minMarketCap!);
    }
    if (filters.minVolume24h && filters.minVolume24h > 0) {
      filtered = filtered.filter((c) => c.volume24h >= filters.minVolume24h!);
    }
    if (filters.minLiquidityRatio && filters.minLiquidityRatio > 0) {
      filtered = filtered.filter((c) => c.volumeMarketCapRatio >= filters.minLiquidityRatio!);
    }

    // Tally category counts before direction/category sub-filtering
    const summary = {
      strongBullish: 0,
      earlyBullish: 0,
      strongBearish: 0,
      earlyBearish: 0,
      decelerating: 0,
      neutral: 0,
      insufficientHistory: 0,
    };
    for (const c of filtered) {
      const cat = c.acceleration?.category;
      if (cat === 'Strong Bullish Acceleration') summary.strongBullish++;
      else if (cat === 'Early Bullish Acceleration') summary.earlyBullish++;
      else if (cat === 'Strong Bearish Acceleration') summary.strongBearish++;
      else if (cat === 'Early Bearish Acceleration') summary.earlyBearish++;
      else if (cat === 'Decelerating') summary.decelerating++;
      else if (cat === 'Neutral') summary.neutral++;
      else summary.insufficientHistory++;
    }

    if (filters.direction === 'bullish') {
      filtered = filtered.filter(
        (c) =>
          c.acceleration?.status === 'valid' &&
          (c.acceleration.accelerationPp ?? 0) > 0 &&
          c.acceleration.direction === 'Bullish'
      );
    } else if (filters.direction === 'bearish') {
      filtered = filtered.filter(
        (c) =>
          c.acceleration?.status === 'valid' &&
          (c.acceleration.accelerationPp ?? 0) < 0 &&
          c.acceleration.direction === 'Bearish'
      );
    }

    if (filters.category && filters.category !== 'all') {
      filtered = filtered.filter((c) => c.acceleration?.category === filters.category);
    }

    // Apply minAccelerationPp threshold filter when user sets > 0 (keep insufficient history visible only if direction=all & minAccel=0)
    if (filters.minAccelerationPp !== undefined && filters.minAccelerationPp > 0) {
      filtered = filtered.filter((c) => {
        const pp = c.acceleration?.accelerationPp;
        if (pp === null || pp === undefined) return false;
        if (filters.direction === 'bullish') return pp >= filters.minAccelerationPp!;
        if (filters.direction === 'bearish') return pp <= -filters.minAccelerationPp!;
        return Math.abs(pp) >= filters.minAccelerationPp!;
      });
    }

    // Sort by strongest acceleration magnitude (or directional signed)
    filtered.sort((a, b) => {
      const av = a.acceleration?.accelerationPp;
      const bv = b.acceleration?.accelerationPp;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (filters.direction === 'bullish') return bv - av;
      if (filters.direction === 'bearish') return av - bv;
      return Math.abs(bv) - Math.abs(av);
    });

    const snapshotIntervalMs = Number(process.env.SNAPSHOT_INTERVAL_MS || '60000');

    return {
      items: filtered,
      totalCount: filtered.length,
      summary,
      window,
      minAccelerationPp: threshold,
      dataMode,
      source,
      dataSource: formatDataSourceLabel(source),
      dataQualityStatus:
        dataMode === 'stale'
          ? 'Stale'
          : dataMode === 'cached'
          ? 'Cached'
          : 'Live',
      cmcRefreshIntervalSec: 60,
      snapshotIntervalSec: Math.round(snapshotIntervalMs / 1000),
      lastCollectionAt: this.lastCollectionAt,
      lastUpdated: new Date().toISOString(),
    };
  }

  public async getUnusualVolumeScanner(
    provider: DataProvider = 'coinmarketcap',
    filters: Partial<UnusualVolumeFilters> = {}
  ) {
    const window: VolumeWindow = filters.window || '1h';
    const thresholds: VolumeThresholds = {
      elevatedMin: Math.max(1.05, Number(filters.thresholds?.elevatedMin ?? DEFAULT_VOLUME_THRESHOLDS.elevatedMin)),
      highMin: Math.max(1.2, Number(filters.thresholds?.highMin ?? DEFAULT_VOLUME_THRESHOLDS.highMin)),
      unusualMin: Math.max(1.5, Number(filters.thresholds?.unusualMin ?? DEFAULT_VOLUME_THRESHOLDS.unusualMin)),
      extremeMin: Math.max(2.0, Number(filters.thresholds?.extremeMin ?? DEFAULT_VOLUME_THRESHOLDS.extremeMin)),
    };

    const { coins, dataMode, source } = await this.getEnrichedCoins(
      provider,
      '24h',
      '15m',
      0.5,
      window,
      thresholds
    );

    // Exclude stablecoins, wrapped tokens, and inactive listings from volume anomaly scans
    let filtered = coins.filter((c) => !c.isStablecoin && !c.isWrapped && c.isActive);

    const rankMode = filters.rankMode || 'top500';
    let minRank = 1;
    let maxRank = 500;
    if (rankMode === 'custom') {
      minRank = Math.max(1, Number(filters.rankMin || 1));
      maxRank = Math.max(minRank, Number(filters.rankMax || 1000));
    } else {
      maxRank = Number(rankMode.replace('top', '')) || 1000;
    }
    filtered = filtered.filter((c) => c.rank >= minRank && c.rank <= maxRank);

    if (filters.sector) {
      filtered = filtered.filter(
        (c) => c.sector === filters.sector || c.sectors.includes(filters.sector!)
      );
    }
    if (filters.minMarketCap && filters.minMarketCap > 0) {
      filtered = filtered.filter((c) => c.marketCap >= filters.minMarketCap!);
    }
    if (filters.minVolume24h && filters.minVolume24h > 0) {
      filtered = filtered.filter((c) => c.volume24h >= filters.minVolume24h!);
    }
    if (filters.customMinWindowVolume && filters.customMinWindowVolume > 0) {
      filtered = filtered.filter(
        (c) =>
          c.unusualVolume?.status === 'valid' &&
          (c.unusualVolume.currentWindowVolume ?? 0) >= filters.customMinWindowVolume!
      );
    }

    const summary = {
      extremeVolume: 0,
      unusualVolume: 0,
      highVolume: 0,
      elevatedVolume: 0,
      bullishExpansion: 0,
      bearishExpansion: 0,
      positiveDivergence: 0,
      weakeningVolume: 0,
      insufficientHistory: 0,
    };

    for (const c of filtered) {
      const uv = c.unusualVolume;
      if (!uv || uv.status !== 'valid') {
        summary.insufficientHistory++;
        continue;
      }
      if (uv.detectionLevel === 'Extreme Volume') summary.extremeVolume++;
      else if (uv.detectionLevel === 'Unusual Volume') summary.unusualVolume++;
      else if (uv.detectionLevel === 'High Volume') summary.highVolume++;
      else if (uv.detectionLevel === 'Elevated Volume') summary.elevatedVolume++;

      if (uv.patternClassification === 'Bullish Volume Expansion') summary.bullishExpansion++;
      else if (uv.patternClassification === 'Bearish Volume Expansion') summary.bearishExpansion++;
      else if (uv.patternClassification === 'Positive Volume Divergence') summary.positiveDivergence++;
      else if (uv.patternClassification === 'Weakening Volume') summary.weakeningVolume++;
    }

    if (filters.minVolumeRatio !== null && filters.minVolumeRatio !== undefined && filters.minVolumeRatio > 0) {
      filtered = filtered.filter(
        (c) =>
          c.unusualVolume?.status === 'valid' &&
          (c.unusualVolume.volumeRatio ?? 0) >= filters.minVolumeRatio!
      );
    }

    const patternFilter = filters.patternFilter || 'all';
    if (patternFilter !== 'all') {
      filtered = filtered.filter((c) => {
        const uv = c.unusualVolume;
        if (!uv || uv.status !== 'valid') return false;
        if (patternFilter === 'bullish_expansion') return uv.patternClassification === 'Bullish Volume Expansion';
        if (patternFilter === 'bearish_expansion') return uv.patternClassification === 'Bearish Volume Expansion';
        if (patternFilter === 'positive_divergence') return uv.patternClassification === 'Positive Volume Divergence';
        if (patternFilter === 'extreme_volume') return uv.detectionLevel === 'Extreme Volume';
        if (patternFilter === 'weakening_volume') return uv.patternClassification === 'Weakening Volume';
        return true;
      });
    }

    filtered.sort((a, b) => {
      const av = a.unusualVolume?.volumeRatio;
      const bv = b.unusualVolume?.volumeRatio;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      return bv - av;
    });

    const snapshotIntervalMs = Number(process.env.SNAPSHOT_INTERVAL_MS || '60000');
    return {
      items: filtered,
      totalCount: filtered.length,
      summary,
      window,
      thresholds,
      dataMode,
      source,
      dataSource: formatDataSourceLabel(source),
      dataQualityStatus:
        dataMode === 'stale'
          ? 'Stale'
          : dataMode === 'cached'
          ? 'Cached'
          : 'Live',
      snapshotIntervalSec: Math.round(snapshotIntervalMs / 1000),
      lastCollectionAt: this.lastCollectionAt,
      lastUpdated: new Date().toISOString(),
    };
  }

  public async getEarlyMomentumScanner(
    provider: DataProvider = 'coinmarketcap',
    tab: 'bullish' | 'bearish' = 'bullish',
    filters: Partial<EarlyMomentumFilters> = {},
    thresholds: MarketCapThresholds = DEFAULT_THRESHOLDS
  ) {
    const tf: '5m' | '10m' | '15m' | '30m' | '1h' = filters.timeframe || '15m';
    const { coins, dataMode, source } = await this.getEnrichedCoins(
      provider,
      tf,
      tf,
      0.4,
      tf,
      undefined,
      true,
      tf
    );

    let filtered = coins.filter((c) => c.isActive);

    // Stablecoin & Wrapped filters
    if (filters.excludeStablecoins !== false) {
      filtered = filtered.filter((c) => !c.isStablecoin);
    }
    if (filters.excludeWrapped !== false) {
      filtered = filtered.filter((c) => !c.isWrapped);
    }

    // Rank filter
    const rankMode = filters.rankMode || 'top500';
    let minRank = 1;
    let maxRank = 500;
    if (rankMode === 'custom') {
      minRank = Math.max(1, Number(filters.rankMin || 1));
      maxRank = Math.max(minRank, Number(filters.rankMax || 1000));
    } else {
      maxRank = Number(rankMode.replace('top', '')) || 1000;
    }
    filtered = filtered.filter((c) => c.rank >= minRank && c.rank <= maxRank);

    // Search filter
    if (filters.search && filters.search.trim().length > 0) {
      const q = filters.search.trim().toLowerCase();
      filtered = filtered.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.symbol.toLowerCase().includes(q) ||
          String(c.id) === q
      );
    }

    // Sectors multi-select
    if (Array.isArray(filters.sectors) && filters.sectors.length > 0) {
      const wanted = new Set(filters.sectors);
      filtered = filtered.filter((c) => c.sectors.some((s) => wanted.has(s)) || wanted.has(c.sector));
    }

    // Market Cap Tier / Custom range
    const capTier = filters.marketCapTier || 'all';
    if (capTier === 'micro') {
      filtered = filtered.filter((c) => c.marketCap < thresholds.microMax);
    } else if (capTier === 'small') {
      filtered = filtered.filter((c) => c.marketCap >= thresholds.microMax && c.marketCap < thresholds.smallMax);
    } else if (capTier === 'mid') {
      filtered = filtered.filter((c) => c.marketCap >= thresholds.smallMax && c.marketCap < thresholds.midMax);
    } else if (capTier === 'large') {
      filtered = filtered.filter((c) => c.marketCap >= thresholds.midMax);
    } else if (capTier === 'custom') {
      if (filters.marketCapMin !== null && filters.marketCapMin !== undefined) {
        filtered = filtered.filter((c) => c.marketCap >= filters.marketCapMin!);
      }
      if (filters.marketCapMax !== null && filters.marketCapMax !== undefined) {
        filtered = filtered.filter((c) => c.marketCap <= filters.marketCapMax!);
      }
    }

    // Min 24h Trading Volume
    if (filters.minVolume24h !== null && filters.minVolume24h !== undefined && filters.minVolume24h > 0) {
      filtered = filtered.filter((c) => c.volume24h >= filters.minVolume24h!);
    }

    // Liquidity Tier & Min Vol/MCap Ratio
    const liqTier = filters.liquidityTier || 'all';
    if (liqTier === 'high') {
      filtered = filtered.filter((c) => c.earlyMomentum?.liquidityStatus === 'High Liquidity');
    } else if (liqTier === 'adequate') {
      filtered = filtered.filter(
        (c) =>
          c.earlyMomentum?.liquidityStatus === 'High Liquidity' ||
          c.earlyMomentum?.liquidityStatus === 'Adequate Liquidity'
      );
    }
    if (filters.minVolMcapRatio !== null && filters.minVolMcapRatio !== undefined && filters.minVolMcapRatio > 0) {
      filtered = filtered.filter((c) => c.volumeMarketCapRatio >= filters.minVolMcapRatio!);
    }

    // Classification summary across screened universe before directional/score sub-filtering
    const summary = {
      strongDevelopingBullish: 0,
      emergingBullish: 0,
      strongDevelopingBearish: 0,
      emergingBearish: 0,
      weakening: 0,
      neutral: 0,
      insufficientData: 0,
    };
    for (const c of filtered) {
      const cls = c.earlyMomentum?.classification;
      if (cls === 'Strong Developing Bullish Momentum') summary.strongDevelopingBullish++;
      else if (cls === 'Emerging Bullish Momentum') summary.emergingBullish++;
      else if (cls === 'Strong Developing Bearish Momentum') summary.strongDevelopingBearish++;
      else if (cls === 'Emerging Bearish Momentum') summary.emergingBearish++;
      else if (cls === 'Momentum Weakening') summary.weakening++;
      else if (cls === 'Neutral') summary.neutral++;
      else summary.insufficientData++;
    }

    // Min Volume Ratio filter
    if (filters.minVolumeRatio !== null && filters.minVolumeRatio !== undefined && filters.minVolumeRatio > 0) {
      filtered = filtered.filter(
        (c) =>
          c.earlyMomentum?.status === 'valid' &&
          (c.earlyMomentum.volumeRatio ?? 0) >= filters.minVolumeRatio!
      );
    }

    // Min & Max Price Movement % filter on the selected early timeframe
    const getTfMove = (em: EarlyMomentumData): number | null => {
      if (tf === '5m') return em.change5m;
      if (tf === '10m') return em.change10m;
      if (tf === '15m') return em.change15m;
      if (tf === '30m') return em.change30m;
      return em.change1h;
    };

    if (
      (filters.minPriceMovePct !== null && filters.minPriceMovePct !== undefined) ||
      (filters.maxPriceMovePct !== null && filters.maxPriceMovePct !== undefined)
    ) {
      filtered = filtered.filter((c) => {
        if (!c.earlyMomentum) return false;
        const move = getTfMove(c.earlyMomentum);
        if (move === null) return false;
        const absMove = Math.abs(move);
        if (filters.minPriceMovePct !== null && filters.minPriceMovePct !== undefined) {
          const minThr = filters.minPriceMovePct;
          if (minThr >= 0 ? absMove < minThr : move < minThr) return false;
        }
        if (filters.maxPriceMovePct !== null && filters.maxPriceMovePct !== undefined) {
          const maxThr = filters.maxPriceMovePct;
          if (maxThr >= 0 ? absMove > maxThr : move > maxThr) return false;
        }
        return true;
      });
    }

    // Classification sub-filter
    const clsFilter = filters.classificationFilter || 'all';
    if (clsFilter !== 'all') {
      const clsMap: Record<string, string> = {
        strong_bullish: 'Strong Developing Bullish Momentum',
        emerging_bullish: 'Emerging Bullish Momentum',
        strong_bearish: 'Strong Developing Bearish Momentum',
        emerging_bearish: 'Emerging Bearish Momentum',
        weakening: 'Momentum Weakening',
      };
      const wantedCls = clsMap[clsFilter];
      if (wantedCls) {
        filtered = filtered.filter((c) => c.earlyMomentum?.classification === wantedCls);
      }
    }

    // Direction / Tab filtering
    const dirFilter = filters.directionFilter || 'tab';
    const effectiveDir = dirFilter === 'tab' ? tab : dirFilter;

    if (effectiveDir === 'bullish') {
      filtered = filtered.filter((c) => {
        const em = c.earlyMomentum;
        if (!em || em.status !== 'valid' || em.earlyBullishScore === null) return false;
        if (clsFilter !== 'all') return true;
        return (
          em.dominantDirection === 'Bullish' ||
          em.earlyBullishScore >= (em.earlyBearishScore ?? 0)
        );
      });
    } else if (effectiveDir === 'bearish') {
      filtered = filtered.filter((c) => {
        const em = c.earlyMomentum;
        if (!em || em.status !== 'valid' || em.earlyBearishScore === null) return false;
        if (clsFilter !== 'all') return true;
        return (
          em.dominantDirection === 'Bearish' ||
          em.earlyBearishScore >= (em.earlyBullishScore ?? 0)
        );
      });
    }

    // Min Early Momentum Score filter
    if (filters.minEarlyScore !== null && filters.minEarlyScore !== undefined && filters.minEarlyScore > 0) {
      const minScore = filters.minEarlyScore;
      filtered = filtered.filter((c) => {
        const em = c.earlyMomentum;
        if (!em || em.status !== 'valid') return false;
        if (effectiveDir === 'bullish') return (em.earlyBullishScore ?? 0) >= minScore;
        if (effectiveDir === 'bearish') return (em.earlyBearishScore ?? 0) >= minScore;
        return Math.max(em.earlyBullishScore ?? 0, em.earlyBearishScore ?? 0) >= minScore;
      });
    }

    // Sort strictly by Early Momentum Score (prioritizing developing alignment over raw 24h % gains/losses)
    filtered.sort((a, b) => {
      const emA = a.earlyMomentum;
      const emB = b.earlyMomentum;
      const validA = emA?.status === 'valid';
      const validB = emB?.status === 'valid';
      if (!validA && !validB) return a.rank - b.rank;
      if (!validA) return 1;
      if (!validB) return -1;

      if (effectiveDir === 'bearish') {
        const diff = (emB!.earlyBearishScore ?? 0) - (emA!.earlyBearishScore ?? 0);
        if (diff !== 0) return diff;
        const accDiff = (emA!.accelerationPp ?? 0) - (emB!.accelerationPp ?? 0);
        if (accDiff !== 0) return accDiff;
        return (emB!.volumeRatio ?? 0) - (emA!.volumeRatio ?? 0);
      }

      if (effectiveDir === 'bullish') {
        const diff = (emB!.earlyBullishScore ?? 0) - (emA!.earlyBullishScore ?? 0);
        if (diff !== 0) return diff;
        const accDiff = (emB!.accelerationPp ?? 0) - (emA!.accelerationPp ?? 0);
        if (accDiff !== 0) return accDiff;
        return (emB!.volumeRatio ?? 0) - (emA!.volumeRatio ?? 0);
      }

      const maxA = Math.max(emA!.earlyBullishScore ?? 0, emA!.earlyBearishScore ?? 0);
      const maxB = Math.max(emB!.earlyBullishScore ?? 0, emB!.earlyBearishScore ?? 0);
      if (maxB !== maxA) return maxB - maxA;
      return (emB!.volumeRatio ?? 0) - (emA!.volumeRatio ?? 0);
    });

    const snapshotIntervalMs = Number(process.env.SNAPSHOT_INTERVAL_MS || '60000');
    return {
      items: filtered,
      totalCount: filtered.length,
      summary,
      tab,
      timeframe: tf,
      dataMode,
      source,
      dataSource: formatDataSourceLabel(source),
      dataQualityStatus:
        dataMode === 'stale'
          ? 'Stale'
          : dataMode === 'cached'
          ? 'Cached'
          : 'Live',
      snapshotIntervalSec: Math.round(snapshotIntervalMs / 1000),
      lastCollectionAt: this.lastCollectionAt,
      detectedAtUtc: new Date().toISOString(),
    };
  }

  public async getDashboardPayload(provider: DataProvider = 'coinmarketcap'): Promise<{
    globalMetrics: GlobalMetrics;
    topGainers: CoinMarketItem[];
    topLosers: CoinMarketItem[];
    trendingCoins: CoinMarketItem[];
    acceleratingCoins: CoinMarketItem[];
    unusualVolumeCoins: CoinMarketItem[];
    earlyMomentumCoins: CoinMarketItem[];
    sectors: SectorSummary[];
    overviewSeries: Record<'1h' | '24h' | '7d' | '30d', MarketOverviewPoint[]>;
    dataMode: 'live' | 'cached' | 'stale';
    dataSource: string;
    lastCollectionAt: string | null;
    lastUpdated: string;
  }> {
    // One centralized fetch & calculation pass powers Overview, Top Movers, Sectors, and all 3 Intelligence Highlights
    const { coins, dataMode, source } = await this.getEnrichedCoins(
      provider,
      '24h',
      '15m',
      0.25,
      '1h',
      undefined,
      true,
      '15m'
    );
    const sectors = await this.getSectors(provider, coins);

    let globalMetrics: GlobalMetrics;
    try {
      globalMetrics = await cmcClient.getGlobalMetrics();
    } catch {
      const totalCap = coins.reduce((a, c) => a + c.marketCap, 0);
      const totalVol = coins.reduce((a, c) => a + c.volume24h, 0);
      const btc = coins.find((c) => c.symbol === 'BTC');
      const eth = coins.find((c) => c.symbol === 'ETH');
      globalMetrics = {
        totalMarketCap: totalCap,
        totalVolume24h: totalVol,
        marketCapChange24h: Number(
          (coins.reduce((a, c) => a + (c.percentChange24h ?? 0), 0) / Math.max(1, coins.length)).toFixed(2)
        ),
        volumeChange24h: 0,
        totalCryptocurrencies: coins.length,
        btcDominance: totalCap > 0 && btc ? Number(((btc.marketCap / totalCap) * 100).toFixed(2)) : 0,
        ethDominance: totalCap > 0 && eth ? Number(((eth.marketCap / totalCap) * 100).toFixed(2)) : 0,
        sentimentLabel: 'Neutral',
        gainingCount: 0,
        losingCount: 0,
        flatCount: 0,
        strongestSector: null,
        weakestSector: null,
        lastUpdated: coins[0]?.lastUpdated || new Date().toISOString(),
        dataMode: dataMode === 'live' ? 'cached' : dataMode,
        provider,
      };
    }

    let gainingCount = 0;
    let losingCount = 0;
    let flatCount = 0;
    for (const c of coins) {
      const ch = c.percentChange24h ?? 0;
      if (ch > 0.5) gainingCount++;
      else if (ch < -0.5) losingCount++;
      else flatCount++;
    }
    const ratio = coins.length > 0 ? gainingCount / coins.length : 0.5;
    let sentimentLabel: GlobalMetrics['sentimentLabel'] = 'Neutral';
    if (ratio >= 0.68) sentimentLabel = 'Bullish';
    else if (ratio >= 0.55) sentimentLabel = 'Moderately Bullish';
    else if (ratio <= 0.32) sentimentLabel = 'Bearish';
    else if (ratio <= 0.45) sentimentLabel = 'Moderately Bearish';

    const sortedBySector = [...sectors].sort((a, b) => b.avgChange24h - a.avgChange24h);
    globalMetrics.gainingCount = gainingCount;
    globalMetrics.losingCount = losingCount;
    globalMetrics.flatCount = flatCount;
    globalMetrics.sentimentLabel = sentimentLabel;
    globalMetrics.strongestSector = sortedBySector[0]
      ? { name: sortedBySector[0].name, avgChange24h: sortedBySector[0].avgChange24h }
      : null;
    globalMetrics.weakestSector = sortedBySector[sortedBySector.length - 1]
      ? {
          name: sortedBySector[sortedBySector.length - 1].name,
          avgChange24h: sortedBySector[sortedBySector.length - 1].avgChange24h,
        }
      : null;

    const nonStable = coins.filter((c) => !c.isStablecoin && !c.isWrapped && c.isActive);
    const topGainers = [...nonStable]
      .filter((c) => (c.percentChange24h ?? 0) > 0)
      .sort((a, b) => (b.percentChange24h ?? 0) - (a.percentChange24h ?? 0))
      .slice(0, 8);
    const topLosers = [...nonStable]
      .filter((c) => (c.percentChange24h ?? 0) < 0)
      .sort((a, b) => (a.percentChange24h ?? 0) - (b.percentChange24h ?? 0))
      .slice(0, 8);

    // Trending coins: high volume turnover + strong momentum
    const trendingCoins = [...nonStable]
      .sort((a, b) => {
        const aHeat = a.volumeMarketCapRatio * 100 + Math.abs(a.percentChange24h ?? 0);
        const bHeat = b.volumeMarketCapRatio * 100 + Math.abs(b.percentChange24h ?? 0);
        return bHeat - aHeat;
      })
      .slice(0, 8);

    // Top 5 Qualifying Accelerating Coins
    const acceleratingCoins = [...nonStable]
      .filter(
        (c) =>
          c.acceleration?.status === 'valid' &&
          c.acceleration.accelerationPp !== null &&
          c.acceleration.category !== 'Neutral' &&
          c.acceleration.category !== 'Insufficient history' &&
          Math.abs(c.acceleration.accelerationPp) >= 0.1
      )
      .sort(
        (a, b) =>
          Math.abs(b.acceleration?.accelerationPp ?? 0) - Math.abs(a.acceleration?.accelerationPp ?? 0)
      )
      .slice(0, 5);

    // Top 5 Qualifying Unusual Volume Coins
    const unusualVolumeCoins = [...nonStable]
      .filter(
        (c) =>
          c.unusualVolume?.status === 'valid' &&
          c.unusualVolume.volumeRatio !== null &&
          c.unusualVolume.volumeRatio >= 1.5
      )
      .sort((a, b) => (b.unusualVolume?.volumeRatio ?? 0) - (a.unusualVolume?.volumeRatio ?? 0))
      .slice(0, 5);

    // Top 5 Qualifying Early Momentum Opportunities
    const earlyMomentumCoins = [...nonStable]
      .filter(
        (c) =>
          c.earlyMomentum?.status === 'valid' &&
          c.earlyMomentum.classification !== 'Neutral' &&
          c.earlyMomentum.classification !== 'Insufficient Data'
      )
      .sort((a, b) => {
        const scoreB = Math.max(
          b.earlyMomentum?.earlyBullishScore ?? 0,
          b.earlyMomentum?.earlyBearishScore ?? 0
        );
        const scoreA = Math.max(
          a.earlyMomentum?.earlyBullishScore ?? 0,
          a.earlyMomentum?.earlyBearishScore ?? 0
        );
        return scoreB - scoreA;
      })
      .slice(0, 5);

    const overviewSeries = this.buildOverviewSeries(globalMetrics);
    const effectiveMode =
      dataMode !== 'live'
        ? dataMode
        : globalMetrics.dataMode !== 'live'
        ? globalMetrics.dataMode
        : 'live';

    return {
      globalMetrics,
      topGainers,
      topLosers,
      trendingCoins,
      acceleratingCoins,
      unusualVolumeCoins,
      earlyMomentumCoins,
      sectors,
      overviewSeries,
      dataMode: effectiveMode,
      dataSource: formatDataSourceLabel(source),
      lastCollectionAt: this.lastCollectionAt,
      lastUpdated: new Date().toISOString(),
    };
  }

  private buildOverviewSeries(global: GlobalMetrics): Record<'1h' | '24h' | '7d' | '30d', MarketOverviewPoint[]> {
    const now = Date.now();
    const configs: Array<{ key: '1h' | '24h' | '7d' | '30d'; points: number; stepMs: number; changePct: number; fmt: 'time' | 'date' }> = [
      { key: '1h', points: 12, stepMs: 5 * 60_000, changePct: 0.45, fmt: 'time' },
      { key: '24h', points: 24, stepMs: 3_600_000, changePct: global.marketCapChange24h || 2.4, fmt: 'time' },
      { key: '7d', points: 28, stepMs: 6 * 3_600_000, changePct: 6.8, fmt: 'date' },
      { key: '30d', points: 30, stepMs: 24 * 3_600_000, changePct: 16.4, fmt: 'date' },
    ];

    const out = {} as Record<'1h' | '24h' | '7d' | '30d', MarketOverviewPoint[]>;
    for (const cfg of configs) {
      const startCap = global.totalMarketCap / (1 + cfg.changePct / 100);
      const pts: MarketOverviewPoint[] = [];
      for (let i = 0; i < cfg.points; i++) {
        const t = i / (cfg.points - 1);
        const ts = new Date(now - (cfg.points - 1 - i) * cfg.stepMs);
        const wave = Math.sin(i * 0.55) * 0.007 + Math.cos(i * 1.1) * 0.004;
        const cap =
          i === cfg.points - 1
            ? global.totalMarketCap
            : startCap + (global.totalMarketCap - startCap) * t + global.totalMarketCap * wave * (1 - t * 0.4);
        pts.push({
          timestamp: ts.toISOString(),
          label: cfg.fmt === 'time' ? ts.toISOString().slice(11, 16) : `${ts.getUTCMonth() + 1}/${ts.getUTCDate()}`,
          totalMarketCap: Math.round(cap),
          volume24h: Math.round(global.totalVolume24h * (0.88 + Math.abs(wave) * 14)),
          btcDominance: Number((global.btcDominance + Math.sin(i * 0.4) * 0.35).toFixed(2)),
          breadthRatio: Number((52 + Math.sin(i * 0.5) * 14).toFixed(1)),
        });
      }
      out[cfg.key] = pts;
    }
    return out;
  }

  public async getSectors(provider: DataProvider = 'coinmarketcap', preloadedCoins?: CoinMarketItem[]): Promise<SectorSummary[]> {
    const coins = preloadedCoins ?? (await this.getEnrichedCoins(provider, '24h')).coins;

    const sectorMap = new Map<string, CoinMarketItem[]>();
    for (const sectorName of ALL_SECTORS) {
      sectorMap.set(sectorName, []);
    }

    for (const coin of coins) {
      const list = coin.sectors.length > 0 ? coin.sectors : [coin.sector];
      for (const s of list) {
        if (!sectorMap.has(s)) sectorMap.set(s, []);
        sectorMap.get(s)!.push(coin);
      }
    }

    const summaries: SectorSummary[] = [];
    for (const [name, list] of sectorMap.entries()) {
      if (list.length === 0) continue;
      const totalMarketCap = list.reduce((a, c) => a + c.marketCap, 0);
      const totalVolume24h = list.reduce((a, c) => a + c.volume24h, 0);
      const avgChange1h = list.reduce((a, c) => a + (c.percentChange1h ?? 0), 0) / list.length;
      const avgChange24h = list.reduce((a, c) => a + (c.percentChange24h ?? 0), 0) / list.length;
      const avgChange7d = list.reduce((a, c) => a + (c.percentChange7d ?? 0), 0) / list.length;

      const sortedPerf = [...list].sort((a, b) => (b.percentChange24h ?? 0) - (a.percentChange24h ?? 0));
      const top = sortedPerf[0];
      const worst = sortedPerf[sortedPerf.length - 1];

      const avgBull = Math.round(list.reduce((a, c) => a + (c.bullishScore ?? 50), 0) / list.length);
      const avgBear = Math.round(list.reduce((a, c) => a + (c.bearishScore ?? 50), 0) / list.length);

      summaries.push({
        name,
        coinCount: list.length,
        totalMarketCap,
        totalVolume24h,
        avgChange1h: Number(avgChange1h.toFixed(2)),
        avgChange24h: Number(avgChange24h.toFixed(2)),
        avgChange7d: Number(avgChange7d.toFixed(2)),
        topCoin: top
          ? {
              id: top.id,
              name: top.name,
              symbol: top.symbol,
              price: top.price,
              change24h: top.percentChange24h ?? 0,
              logo: top.logo,
            }
          : null,
        worstCoin: worst
          ? {
              id: worst.id,
              name: worst.name,
              symbol: worst.symbol,
              price: worst.price,
              change24h: worst.percentChange24h ?? 0,
              logo: worst.logo,
            }
          : null,
        bullishMomentumScore: avgBull,
        bearishMomentumScore: avgBear,
        source: 'cmc_tags_aggregated',
      });
    }

    return summaries;
  }

  public async getCoinDetail(
    coinId: number,
    provider: DataProvider = 'coinmarketcap',
    timeframe: TimeframeKey = '24h'
  ): Promise<CoinDetailResponse | null> {
    const { coins, source, dataMode } = await this.getEnrichedCoins(provider, timeframe);
    const coin = coins.find((c) => c.id === coinId || c.slug === String(coinId));
    if (!coin) return null;

    let description = `${coin.name} (${coin.symbol}) is ranked #${coin.rank} by market capitalization within the ${coin.sector} sector. Real-time market valuation, volume turnover, and multi-timeframe momentum are tracked by CoinPulse.`;
    let website: string | null = null;
    let explorer: string | null = null;

    if (cmcClient.isConfigured()) {
      const info = await cmcClient.getCoinInfo(coin.id);
      if (info) {
        if (info.description) description = info.description;
        if (info.website) website = info.website;
        if (info.explorer) explorer = info.explorer;
      }
    }

    const timeframeChanges = {} as CoinDetailResponse['timeframeChanges'];
    for (const tf of TIMEFRAME_OPTIONS) {
      const res = this.computeTimeframeChange(coin, source, tf.key);
      timeframeChanges[tf.key] = {
        pct: res.pct,
        abs: res.abs,
        status: res.status,
        baselineAt: res.baselineAt,
      };
    }

    const sectorPeers = coins
      .filter((c) => c.id !== coin.id && (c.sector === coin.sector || c.sectors.includes(coin.sector)))
      .slice(0, 6);
    const sectorAvgChange24h =
      sectorPeers.length > 0
        ? Number((sectorPeers.reduce((a, p) => a + (p.percentChange24h ?? 0), 0) / sectorPeers.length).toFixed(2))
        : 0;

    const snaps = storage.getCoinSnapshots(source, coin.id);

    // Compute Unusual Volume across all 9 comparable windows (using CMC OHLCV bars when available)
    let hourlyOhlcv: CoinCandlePoint[] | undefined;
    let dailyOhlcv: CoinCandlePoint[] | undefined;
    if (provider === 'coinmarketcap' && cmcClient.isConfigured()) {
      const [hBars, dBars] = await Promise.all([
        cmcClient.getCoinOhlcv(coin.id, '1h'),
        cmcClient.getCoinOhlcv(coin.id, '30d'),
      ]);
      if (hBars && hBars.length > 0) hourlyOhlcv = hBars;
      if (dBars && dBars.length > 0) dailyOhlcv = dBars;
    }

    const unusualVolumeWindows = {} as Record<VolumeWindow, UnusualVolumeData>;
    for (const vw of VOLUME_WINDOWS) {
      const candles =
        vw.key === '1h' || vw.key === '4h' || vw.key === '12h'
          ? hourlyOhlcv
          : vw.key === '24h' || vw.key === '7d'
          ? dailyOhlcv
          : undefined;
      unusualVolumeWindows[vw.key] = calculateCoinUnusualVolume({
        coinId: coin.id,
        currentPrice: coin.price,
        currentVolume24h: coin.volume24h,
        currentPriceUtc: coin.lastUpdated,
        priceChange1h: coin.percentChange1h,
        priceChange24h: coin.percentChange24h,
        priceChange7d: coin.percentChange7d,
        source,
        window: vw.key,
        ohlcvCandles: candles,
      });
    }

    const marketAvgChange1h =
      coins.length > 0
        ? Number((coins.reduce((a, c) => a + (c.percentChange1h ?? 0), 0) / coins.length).toFixed(2))
        : 0;
    const sectorAvgChange1h =
      sectorPeers.length > 0
        ? Number((sectorPeers.reduce((a, p) => a + (p.percentChange1h ?? 0), 0) / sectorPeers.length).toFixed(2))
        : marketAvgChange1h;

    const structureCandles =
      hourlyOhlcv && hourlyOhlcv.length >= 8
        ? hourlyOhlcv
        : dailyOhlcv && dailyOhlcv.length >= 8
        ? dailyOhlcv
        : undefined;

    const detailEarlyTf: '5m' | '10m' | '15m' | '30m' | '1h' =
      timeframe === '5m' || timeframe === '10m' || timeframe === '15m' || timeframe === '30m' || timeframe === '1h'
        ? timeframe
        : '15m';

    const earlyMomentum = calculateEarlyMomentum({
      coinId: coin.id,
      symbol: coin.symbol,
      sector: coin.sector,
      currentPrice: coin.price,
      marketCap: coin.marketCap,
      volume24h: coin.volume24h,
      numMarketPairs: coin.numMarketPairs,
      lastUpdated: coin.lastUpdated,
      percentChange1h: coin.percentChange1h,
      percentChange24h: coin.percentChange24h,
      percentChange7d: coin.percentChange7d,
      source,
      timeframe: detailEarlyTf,
      sectorAvgChange1h,
      marketAvgChange1h,
      ohlcvCandles: structureCandles,
    });

    const refreshedIntel = calculateCoinPulseIntelligence({
      priceChangePct: coin.selectedTimeframeChangePct,
      bullishScore: coin.bullishScore,
      bearishScore: coin.bearishScore,
      momentumStatus: coin.momentumStatus,
      acceleration: coin.acceleration!,
      unusualVolume: unusualVolumeWindows[detailEarlyTf === '1h' ? '1h' : '1h'] ?? coin.unusualVolume!,
      earlyMomentum,
      volumeMarketCapRatio: coin.volumeMarketCapRatio,
      volume24h: coin.volume24h,
      marketCap: coin.marketCap,
      dataMode,
      source,
      timeframe,
      lastUpdatedUtc: coin.lastUpdated,
    });

    return {
      coin: {
        ...coin,
        earlyMomentum,
        intelligence: refreshedIntel,
      },
      description,
      website,
      explorer,
      sectorPeers,
      sectorAvgChange24h,
      snapshotCount: snaps.length,
      earliestSnapshotAt: snaps[0]?.timestamp ?? null,
      timeframeChanges,
      unusualVolumeWindows,
      earlyMomentum,
    };
  }

  public async getCoinChart(coinId: number, range: string, _provider: DataProvider = 'coinmarketcap'): Promise<CoinCandlePoint[]> {
    if (!cmcClient.isConfigured()) {
      throw new Error('Historical chart data requires CMC_API_KEY in server environment secrets.');
    }

    const ohlcv = await cmcClient.getCoinOhlcv(coinId, range);
    if (ohlcv && ohlcv.length > 0) return ohlcv;

    // Fallback to stored UTC snapshots for short intervals
    const rangeMinutes: Record<string, number> = {
      '5m': 5,
      '15m': 15,
      '1h': 60,
      '4h': 240,
      '24h': 1440,
      '7d': 10080,
      '30d': 43200,
      '90d': 129600,
    };
    const mins = rangeMinutes[range] || 1440;
    const snaps = storage.getCoinSnapshots('coinmarketcap', coinId, Date.now() - mins * 60_000);
    return snaps.map((s) => ({
      timestamp: s.timestamp,
      label: s.timestamp.slice(11, 16),
      price: s.price_usd,
      open: s.price_usd,
      high: s.price_usd,
      low: s.price_usd,
      close: s.price_usd,
      volume: s.volume_24h,
      source: 'snapshot',
    }));
  }

  public evaluateAlertRules(
    rules: AlertRule[],
    coins: CoinMarketItem[],
    existingTriggered: TriggeredAlert[]
  ): { updatedRules: AlertRule[]; newTriggers: TriggeredAlert[] } {
    const coinMap = new Map(coins.map((c) => [c.id, c]));
    const nowMs = Date.now();
    const newTriggers: TriggeredAlert[] = [];

    const updatedRules = rules.map((rule) => {
      if (!rule.enabled) return rule;
      const coin = coinMap.get(rule.coinId);
      if (!coin) return rule;

      // Check cooldown to prevent duplicate alerts for the same unchanged condition
      if (rule.lastTriggeredAt) {
        const lastMs = Date.parse(rule.lastTriggeredAt);
        if (Number.isFinite(lastMs) && nowMs - lastMs < (rule.cooldownMinutes || 30) * 60_000) {
          return rule;
        }
      }

      const tfPct = coin.selectedTimeframeChangePct ?? coin.percentChange24h ?? 0;
      let triggered = false;
      let actualValue = 0;
      let message = '';

      switch (rule.conditionType) {
        case 'pct_above':
          actualValue = tfPct;
          triggered = tfPct >= rule.threshold;
          message = `${coin.symbol} gained +${tfPct.toFixed(2)}% (target >= +${rule.threshold}%)`;
          break;
        case 'pct_below':
          actualValue = tfPct;
          triggered = tfPct <= -Math.abs(rule.threshold);
          message = `${coin.symbol} dropped ${tfPct.toFixed(2)}% (target <= -${Math.abs(rule.threshold)}%)`;
          break;
        case 'price_above':
          actualValue = coin.price;
          triggered = coin.price >= rule.threshold;
          message = `${coin.symbol} crossed above $${rule.threshold.toLocaleString()} (now $${coin.price.toLocaleString()})`;
          break;
        case 'price_below':
          actualValue = coin.price;
          triggered = coin.price <= rule.threshold;
          message = `${coin.symbol} fell below $${rule.threshold.toLocaleString()} (now $${coin.price.toLocaleString()})`;
          break;
        case 'volume_above':
          actualValue = coin.volume24h;
          triggered = coin.volume24h >= rule.threshold;
          message = `${coin.symbol} 24h volume exceeded $${(rule.threshold / 1e6).toFixed(1)}M`;
          break;
        case 'bullish_score_above':
          actualValue = coin.bullishScore ?? 0;
          triggered = (coin.bullishScore ?? 0) >= rule.threshold;
          message = `${coin.symbol} Bullish Momentum Score reached ${coin.bullishScore}/100`;
          break;
        case 'bearish_score_above':
          actualValue = coin.bearishScore ?? 0;
          triggered = (coin.bearishScore ?? 0) >= rule.threshold;
          message = `${coin.symbol} Bearish Momentum Score reached ${coin.bearishScore}/100`;
          break;
      }

      if (triggered) {
        const nowIso = new Date(nowMs).toISOString();
        newTriggers.push({
          id: crypto.randomUUID(),
          ruleId: rule.id,
          coinId: coin.id,
          coinSymbol: coin.symbol,
          coinName: coin.name,
          conditionType: rule.conditionType,
          threshold: rule.threshold,
          actualValue,
          timeframe: rule.timeframe,
          message,
          triggeredAt: nowIso,
          read: false,
        });
        return {
          ...rule,
          lastTriggeredAt: nowIso,
          lastTriggeredValue: actualValue,
        };
      }
      return rule;
    });

    if (newTriggers.length > 0) {
      // keep existingTriggered untouched; caller prepends newTriggers
      void existingTriggered;
    }

    return { updatedRules, newTriggers };
  }

  private evaluateAllAlerts(
    rawCoins: NormalizedRawCoin[],
    source: 'coinmarketcap'
  ) {
    const anon = storage.getAnonymousAlerts();
    if (anon.alerts.length === 0) return;

    const enriched: CoinMarketItem[] = rawCoins.map((c) => {
      const tfRes = this.computeTimeframeChange(c, source, '24h');
      const momentum = calculateMomentumScores({
        selectedChangePct: tfRes.pct,
        percentChange1h: c.percentChange1h,
        percentChange24h: c.percentChange24h,
        percentChange7d: c.percentChange7d,
        volume24h: c.volume24h,
        marketCap: c.marketCap,
        volumeChange24h: c.volumeChange24h,
        timeframeMinutes: 1440,
      });
      return {
        ...c,
        volumeMarketCapRatio: c.marketCap > 0 ? c.volume24h / c.marketCap : 0,
        percentChange5m: null,
        selectedTimeframeChangePct: tfRes.pct,
        selectedTimeframeAbsChange: tfRes.abs,
        selectedTimeframeStatus: tfRes.status,
        selectedTimeframeBaselinePrice: tfRes.baselinePrice,
        selectedTimeframeBaselineAt: tfRes.baselineAt,
        bullishScore: momentum.bullishScore,
        bearishScore: momentum.bearishScore,
        momentumStatus: momentum.momentumStatus,
        momentumBreakdown: momentum.breakdown,
      };
    });

    const { updatedRules, newTriggers } = this.evaluateAlertRules(anon.alerts, enriched, anon.triggered);
    if (newTriggers.length > 0) {
      storage.saveAnonymousAlerts(updatedRules, [...newTriggers, ...anon.triggered]);
    }
  }
}

export const marketEngine = new MarketEngine();
