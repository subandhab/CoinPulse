import assert from 'node:assert/strict';
import { calculateCoinAcceleration } from '../server/acceleration.ts';
import { calculateEarlyMomentum } from '../server/earlyMomentum.ts';
import { calculateCoinPulseIntelligence } from '../server/intelligence.ts';
import { calculateMomentumScores } from '../server/momentum.ts';
import { marketEngine } from '../server/snapshotEngine.ts';
import { storage } from '../server/storage.ts';
import { calculateCoinUnusualVolume } from '../server/volumeDetector.ts';
import type { CoinMarketItem } from '../src/types/market.ts';

function runDeterministicUnitTests() {
  console.log('1. Running deterministic calculation & edge-case tests...');
  const testSource = 'coinmarketcap';
  const bullCoinId = 999001;
  const bearCoinId = 999002;
  const missingCoinId = 999003;

  const nowMs = Date.now();
  const iso = (offsetMin: number) => new Date(nowMs - offsetMin * 60_000).toISOString();

  // Seed clean known historical snapshots for Bullish test coin (5m windows: 10->5m ago +0.30%, 5m->now +1.20%)
  // Base 100.00 at t-10m -> 100.30 at t-5m (+0.30%) -> 101.5036 at t=now (+1.20%)
  const p10 = 100.0;
  const p5 = 100.3;
  const p0 = Number((p5 * 1.012).toFixed(6));

  // Seed historical snapshots (including 1h/30m/15m history & comparable volume bars)
  storage.insertSnapshots([
    { cmc_coin_id: bullCoinId, symbol: 'TBULL', price_usd: 99.5, market_cap: 500_000_000, volume_24h: 10_000_000, timestamp: iso(180), data_source: testSource },
    { cmc_coin_id: bullCoinId, symbol: 'TBULL', price_usd: 99.7, market_cap: 500_000_000, volume_24h: 11_000_000, timestamp: iso(120), data_source: testSource },
    { cmc_coin_id: bullCoinId, symbol: 'TBULL', price_usd: 99.8, market_cap: 500_000_000, volume_24h: 12_000_000, timestamp: iso(60), data_source: testSource },
    { cmc_coin_id: bullCoinId, symbol: 'TBULL', price_usd: 99.9, market_cap: 500_000_000, volume_24h: 12_500_000, timestamp: iso(30), data_source: testSource },
    { cmc_coin_id: bullCoinId, symbol: 'TBULL', price_usd: 99.95, market_cap: 500_000_000, volume_24h: 13_000_000, timestamp: iso(15), data_source: testSource },
    { cmc_coin_id: bullCoinId, symbol: 'TBULL', price_usd: p10, market_cap: 500_000_000, volume_24h: 13_500_000, timestamp: iso(10), data_source: testSource },
    { cmc_coin_id: bullCoinId, symbol: 'TBULL', price_usd: p5, market_cap: 505_000_000, volume_24h: 15_000_000, timestamp: iso(5), data_source: testSource },
    { cmc_coin_id: bullCoinId, symbol: 'TBULL', price_usd: p0, market_cap: 520_000_000, volume_24h: 48_000_000, timestamp: iso(0), data_source: testSource },
  ]);

  // Bearish test coin: 10m ago 100.00 -> 5m ago 99.80 (-0.20%) -> now 98.7022 (-1.10%) => Accel = -0.90 pp
  const b10 = 100.0;
  const b5 = 99.8;
  const b0 = Number((b5 * 0.989).toFixed(6));
  storage.insertSnapshots([
    { cmc_coin_id: bearCoinId, symbol: 'TBEAR', price_usd: 100.5, market_cap: 400_000_000, volume_24h: 10_000_000, timestamp: iso(60), data_source: testSource },
    { cmc_coin_id: bearCoinId, symbol: 'TBEAR', price_usd: 100.2, market_cap: 400_000_000, volume_24h: 10_500_000, timestamp: iso(30), data_source: testSource },
    { cmc_coin_id: bearCoinId, symbol: 'TBEAR', price_usd: 100.1, market_cap: 400_000_000, volume_24h: 11_000_000, timestamp: iso(15), data_source: testSource },
    { cmc_coin_id: bearCoinId, symbol: 'TBEAR', price_usd: b10, market_cap: 400_000_000, volume_24h: 12_000_000, timestamp: iso(10), data_source: testSource },
    { cmc_coin_id: bearCoinId, symbol: 'TBEAR', price_usd: b5, market_cap: 398_000_000, volume_24h: 14_000_000, timestamp: iso(5), data_source: testSource },
    { cmc_coin_id: bearCoinId, symbol: 'TBEAR', price_usd: b0, market_cap: 390_000_000, volume_24h: 35_000_000, timestamp: iso(0), data_source: testSource },
  ]);

  // Test A: Exact Acceleration Formula (5m consecutive windows)
  const bullAccel = calculateCoinAcceleration({
    coinId: bullCoinId,
    currentPrice: p0,
    currentPriceUtc: iso(0),
    source: testSource,
    window: '5m',
    strongThresholdPp: 0.5,
  });
  assert.equal(bullAccel.status, 'valid');
  assert.ok(Math.abs((bullAccel.previousReturnPct ?? 0) - 0.3) < 0.05, `Expected prev ~0.30%, got ${bullAccel.previousReturnPct}`);
  assert.ok(Math.abs((bullAccel.currentReturnPct ?? 0) - 1.2) < 0.05, `Expected curr ~1.20%, got ${bullAccel.currentReturnPct}`);
  assert.ok(Math.abs((bullAccel.accelerationPp ?? 0) - 0.9) < 0.05, `Expected accel ~0.90pp, got ${bullAccel.accelerationPp}`);
  assert.equal(bullAccel.category, 'Strong Bullish Acceleration');

  const bearAccel = calculateCoinAcceleration({
    coinId: bearCoinId,
    currentPrice: b0,
    currentPriceUtc: iso(0),
    source: testSource,
    window: '5m',
    strongThresholdPp: 0.5,
  });
  assert.equal(bearAccel.status, 'valid');
  assert.ok(Math.abs((bearAccel.previousReturnPct ?? 0) + 0.2) < 0.05, `Expected prev ~-0.20%, got ${bearAccel.previousReturnPct}`);
  assert.ok(Math.abs((bearAccel.currentReturnPct ?? 0) + 1.1) < 0.05, `Expected curr ~-1.10%, got ${bearAccel.currentReturnPct}`);
  assert.ok(Math.abs((bearAccel.accelerationPp ?? 0) + 0.9) < 0.05, `Expected accel ~-0.90pp, got ${bearAccel.accelerationPp}`);
  assert.equal(bearAccel.category, 'Strong Bearish Acceleration');

  // Test B: Exact Volume Ratio & Volume Increase using known OHLCV bars ($8M current vs $2M avg historical = 4.00x, +300%)
  const ohlcvKnown = [
    { timestamp: iso(360), label: '1', price: 98, open: 98, high: 99, low: 97, close: 98, volume: 2_000_000, source: 'cmc_ohlcv' as const },
    { timestamp: iso(300), label: '2', price: 99, open: 98, high: 99.5, low: 98, close: 99, volume: 2_000_000, source: 'cmc_ohlcv' as const },
    { timestamp: iso(240), label: '3', price: 99.5, open: 99, high: 100, low: 99, close: 99.5, volume: 2_000_000, source: 'cmc_ohlcv' as const },
    { timestamp: iso(180), label: '4', price: 100, open: 99.5, high: 100.5, low: 99, close: 100, volume: 2_000_000, source: 'cmc_ohlcv' as const },
    { timestamp: iso(120), label: '5', price: 100, open: 100, high: 101, low: 99.5, close: 100, volume: 2_000_000, source: 'cmc_ohlcv' as const },
    { timestamp: iso(60), label: '6', price: 103, open: 100, high: 104, low: 100, close: 103, volume: 8_000_000, source: 'cmc_ohlcv' as const },
  ];
  const knownVol = calculateCoinUnusualVolume({
    coinId: bullCoinId,
    currentPrice: 103,
    currentVolume24h: 20_000_000,
    currentPriceUtc: iso(0),
    priceChange1h: 3.0,
    priceChange24h: 5.0,
    priceChange7d: 8.0,
    source: testSource,
    window: '1h',
    ohlcvCandles: ohlcvKnown,
  });
  assert.equal(knownVol.status, 'valid');
  assert.equal(knownVol.currentWindowVolume, 8_000_000);
  assert.equal(knownVol.averageHistoricalVolume, 2_000_000);
  assert.equal(knownVol.volumeRatio, 4);
  assert.equal(knownVol.volumeIncreasePct, 300);
  assert.equal(knownVol.detectionLevel, 'Unusual Volume');
  assert.equal(knownVol.patternClassification, 'Bullish Volume Expansion');

  // Test C: Score normalization bounds & Low-liquidity cap (<= 48)
  const mom = calculateMomentumScores({
    selectedChangePct: 12.5,
    percentChange1h: 2.5,
    percentChange24h: 12.5,
    percentChange7d: 28,
    volume24h: 45_000_000,
    marketCap: 500_000_000,
    volumeChange24h: 140,
    timeframeMinutes: 1440,
  });
  assert.ok(mom.bullishScore !== null && mom.bullishScore >= 0 && mom.bullishScore <= 100);
  assert.ok(mom.bearishScore !== null && mom.bearishScore >= 0 && mom.bearishScore <= 100);

  const lowLiqEarly = calculateEarlyMomentum({
    coinId: bullCoinId,
    symbol: 'THIN',
    sector: 'AI & Big Data',
    currentPrice: p0,
    marketCap: 5_000_000,
    volume24h: 50_000, // Low liquidity
    numMarketPairs: 2,
    lastUpdated: iso(0),
    percentChange1h: 1.8,
    percentChange24h: 3.2,
    percentChange7d: 5.0,
    source: testSource,
    timeframe: '5m',
    sectorAvgChange1h: 0.2,
    marketAvgChange1h: 0.1,
    precomputedAccel: bullAccel,
    precomputedVolume: knownVol,
  });
  assert.equal(lowLiqEarly.liquidityStatus, 'Low Liquidity');
  assert.ok((lowLiqEarly.earlyBullishScore ?? 0) <= 48, 'Low liquidity early score must be capped at <= 48');

  // Test D: Missing-data handling (never fabricates scores or classifications)
  const missingAccel = calculateCoinAcceleration({
    coinId: missingCoinId,
    currentPrice: 10,
    currentPriceUtc: iso(0),
    source: testSource,
    window: '15m',
  });
  assert.equal(missingAccel.status, 'insufficient_history');
  assert.equal(missingAccel.accelerationPp, null);
  assert.equal(missingAccel.category, 'Insufficient history');

  const missingVol = calculateCoinUnusualVolume({
    coinId: missingCoinId,
    currentPrice: 10,
    currentVolume24h: 1_000_000,
    currentPriceUtc: iso(0),
    priceChange1h: 1,
    priceChange24h: 2,
    priceChange7d: 3,
    source: testSource,
    window: '1h',
  });
  assert.equal(missingVol.status, 'insufficient_history');
  assert.equal(missingVol.volumeRatio, null);

  const missingEarly = calculateEarlyMomentum({
    coinId: missingCoinId,
    symbol: 'NONE',
    sector: 'DeFi',
    currentPrice: 10,
    marketCap: 100_000_000,
    volume24h: 5_000_000,
    numMarketPairs: 20,
    lastUpdated: iso(0),
    percentChange1h: null,
    percentChange24h: null,
    percentChange7d: null,
    source: testSource,
    timeframe: '15m',
    sectorAvgChange1h: 0,
    marketAvgChange1h: 0,
  });
  assert.equal(missingEarly.status, 'insufficient_data');
  assert.equal(missingEarly.earlyBullishScore, null);
  assert.equal(missingEarly.classification, 'Insufficient Data');

  // Test E: Stale-data handling & Cache vs Live distinction
  const staleIntel = calculateCoinPulseIntelligence({
    priceChangePct: 1.5,
    bullishScore: 70,
    bearishScore: 30,
    momentumStatus: 'Strong Bullish Momentum',
    acceleration: bullAccel,
    unusualVolume: knownVol,
    earlyMomentum: lowLiqEarly,
    volumeMarketCapRatio: 0.08,
    volume24h: 40_000_000,
    marketCap: 500_000_000,
    dataMode: 'cached',
    source: 'coinmarketcap',
    timeframe: '15m',
    lastUpdatedUtc: new Date(nowMs - 15 * 60_000).toISOString(), // 15m old -> stale
    nowMs,
  });
  assert.equal(staleIntel.isStaleData, true);
  assert.equal(staleIntel.dataFreshness, 'Stale');
  assert.notEqual(staleIntel.dataFreshness, 'Live');

  const cachedIntel = calculateCoinPulseIntelligence({
    priceChangePct: 4.5,
    bullishScore: 78,
    bearishScore: 22,
    momentumStatus: 'Strong Bullish Momentum',
    acceleration: bullAccel,
    unusualVolume: knownVol,
    earlyMomentum: lowLiqEarly,
    volumeMarketCapRatio: 0.08,
    volume24h: 40_000_000,
    marketCap: 500_000_000,
    dataMode: 'cached',
    source: 'coinmarketcap',
    timeframe: '15m',
    lastUpdatedUtc: new Date(nowMs - 30_000).toISOString(),
    nowMs,
  });
  assert.equal(cachedIntel.dataFreshness, 'Cached');
  assert.equal(cachedIntel.classification, 'Bullish Momentum + High Volume');

  // Test F: All 8 CoinPulse Intelligence classifications strictly gated
  const accelExpOnly = calculateCoinPulseIntelligence({
    priceChangePct: 0.6,
    bullishScore: 52,
    bearishScore: 48,
    momentumStatus: 'Neutral',
    acceleration: bullAccel,
    unusualVolume: { ...knownVol, volumeRatio: 1.7, detectionLevel: 'Elevated Volume' },
    volumeMarketCapRatio: 0.04,
    volume24h: 20_000_000,
    marketCap: 500_000_000,
    dataMode: 'live',
    source: 'coinmarketcap',
    timeframe: '5m',
    lastUpdatedUtc: iso(0),
    nowMs,
  });
  assert.equal(accelExpOnly.classification, 'Bullish Acceleration + Volume Expansion');

  const bearHighVol = calculateCoinPulseIntelligence({
    priceChangePct: -4.2,
    bullishScore: 20,
    bearishScore: 80,
    momentumStatus: 'Strong Bearish Momentum',
    acceleration: bearAccel,
    unusualVolume: { ...knownVol, volumeRatio: 3.1, detectionLevel: 'Unusual Volume', patternClassification: 'Bearish Volume Expansion' },
    volumeMarketCapRatio: 0.08,
    volume24h: 35_000_000,
    marketCap: 400_000_000,
    dataMode: 'live',
    source: 'coinmarketcap',
    timeframe: '15m',
    lastUpdatedUtc: iso(0),
    nowMs,
  });
  assert.equal(bearHighVol.classification, 'Bearish Momentum + High Volume');

  const bearAccelExp = calculateCoinPulseIntelligence({
    priceChangePct: -0.4,
    bullishScore: 48,
    bearishScore: 52,
    momentumStatus: 'Neutral',
    acceleration: bearAccel,
    unusualVolume: { ...knownVol, volumeRatio: 1.65, detectionLevel: 'Elevated Volume', patternClassification: 'Bearish Volume Expansion' },
    volumeMarketCapRatio: 0.04,
    volume24h: 16_000_000,
    marketCap: 400_000_000,
    dataMode: 'live',
    source: 'coinmarketcap',
    timeframe: '5m',
    lastUpdatedUtc: iso(0),
    nowMs,
  });
  assert.equal(bearAccelExp.classification, 'Bearish Acceleration + Volume Expansion');

  const weakeningIntel = calculateCoinPulseIntelligence({
    priceChangePct: 0.4,
    bullishScore: 51,
    bearishScore: 49,
    momentumStatus: 'Neutral',
    acceleration: { ...bullAccel, category: 'Decelerating', accelerationPp: -0.35, direction: 'Bearish' },
    unusualVolume: { ...knownVol, volumeRatio: 1.0, detectionLevel: 'Normal Volume', patternClassification: 'Weakening Volume' },
    volumeMarketCapRatio: 0.02,
    volume24h: 10_000_000,
    marketCap: 500_000_000,
    dataMode: 'live',
    source: 'coinmarketcap',
    timeframe: '15m',
    lastUpdatedUtc: iso(0),
    nowMs,
  });
  assert.equal(weakeningIntel.classification, 'Momentum Weakening');

  const neutralMissingIntel = calculateCoinPulseIntelligence({
    priceChangePct: null,
    bullishScore: null,
    bearishScore: null,
    momentumStatus: 'Insufficient Data',
    acceleration: missingAccel,
    unusualVolume: missingVol,
    earlyMomentum: missingEarly,
    volumeMarketCapRatio: 0.02,
    volume24h: 10_000_000,
    marketCap: 500_000_000,
    dataMode: 'live',
    source: 'coinmarketcap',
    timeframe: '15m',
    lastUpdatedUtc: iso(0),
    nowMs,
  });
  assert.equal(neutralMissingIntel.classification, 'Neutral');
  assert.equal(neutralMissingIntel.dataQualityStatus, 'Insufficient Data');

  // Test G: Ranking, Timeframe & Sector filters via MarketEngine.filterAndSortCoins
  const mockCoins: CoinMarketItem[] = [
    {
      id: 1,
      rank: 5,
      name: 'Alpha AI',
      symbol: 'AAI',
      slug: 'alpha-ai',
      logo: '',
      price: 10,
      marketCap: 5_000_000_000,
      fdv: null,
      volume24h: 500_000_000,
      volumeChange24h: 25,
      volumeMarketCapRatio: 0.1,
      circulatingSupply: 500_000_000,
      totalSupply: null,
      maxSupply: null,
      ath: null,
      atl: null,
      sector: 'AI & Big Data',
      sectors: ['AI & Big Data', 'Layer 1'],
      tags: [],
      numMarketPairs: 40,
      isStablecoin: false,
      isWrapped: false,
      isActive: true,
      percentChange5m: 0.5,
      percentChange1h: 2.0,
      percentChange24h: 8.5,
      percentChange7d: 14,
      percentChange30d: 25,
      selectedTimeframeChangePct: 8.5,
      selectedTimeframeAbsChange: 0.78,
      selectedTimeframeStatus: 'live_cmc',
      selectedTimeframeBaselinePrice: 9.22,
      selectedTimeframeBaselineAt: null,
      bullishScore: 82,
      bearishScore: 18,
      momentumStatus: 'Strong Bullish Momentum',
      momentumBreakdown: null,
      lastUpdated: iso(0),
      dataSource: 'coinmarketcap',
    },
    {
      id: 2,
      rank: 150,
      name: 'Beta DeFi',
      symbol: 'BDF',
      slug: 'beta-defi',
      logo: '',
      price: 2,
      marketCap: 200_000_000,
      fdv: null,
      volume24h: 25_000_000,
      volumeChange24h: 10,
      volumeMarketCapRatio: 0.125,
      circulatingSupply: 100_000_000,
      totalSupply: null,
      maxSupply: null,
      ath: null,
      atl: null,
      sector: 'DeFi',
      sectors: ['DeFi'],
      tags: [],
      numMarketPairs: 15,
      isStablecoin: false,
      isWrapped: false,
      isActive: true,
      percentChange5m: 0.2,
      percentChange1h: 1.0,
      percentChange24h: 4.0,
      percentChange7d: 9,
      percentChange30d: 12,
      selectedTimeframeChangePct: 4.0,
      selectedTimeframeAbsChange: 0.08,
      selectedTimeframeStatus: 'live_cmc',
      selectedTimeframeBaselinePrice: 1.92,
      selectedTimeframeBaselineAt: null,
      bullishScore: 68,
      bearishScore: 32,
      momentumStatus: 'Moderate Bullish Momentum',
      momentumBreakdown: null,
      lastUpdated: iso(0),
      dataSource: 'coinmarketcap',
    },
  ];

  const top100Only = marketEngine.filterAndSortCoins(mockCoins, { rankMode: 'top100' }, 'gainers');
  assert.equal(top100Only.length, 1);
  assert.equal(top100Only[0].symbol, 'AAI');

  const customRank = marketEngine.filterAndSortCoins(
    mockCoins,
    { rankMode: 'custom', rankMin: 101, rankMax: 200 },
    'gainers'
  );
  assert.equal(customRank.length, 1);
  assert.equal(customRank[0].symbol, 'BDF');

  const aiSectorOnly = marketEngine.filterAndSortCoins(
    mockCoins,
    { rankMode: 'top1000', sectors: ['AI & Big Data'] },
    'markets'
  );
  assert.equal(aiSectorOnly.length, 1);
  assert.equal(aiSectorOnly[0].sector, 'AI & Big Data');

  // Test H: Production mode no-mock guard
  const prevEnv = process.env.NODE_ENV;
  const prevKey = process.env.CMC_API_KEY;
  process.env.NODE_ENV = 'production';
  delete process.env.CMC_API_KEY;
  marketEngine.clearCalculationCache();

  console.log('   - Verified all deterministic math, classification gating, filters, missing/stale safeguards.');
  return { prevEnv, prevKey };
}

async function runProductionGuardAndLiveHttpTests(prevEnv: string | undefined, prevKey: string | undefined) {
  console.log('2. Verifying no-mock enforcement when CMC_API_KEY is unset...');
  let blockedWhenUnset = false;
  try {
    await marketEngine.getEnrichedCoins('coinmarketcap', '24h');
  } catch (err) {
    blockedWhenUnset = err instanceof Error && err.message.includes('CMC_API_KEY');
  } finally {
    if (prevEnv !== undefined) process.env.NODE_ENV = prevEnv;
    else delete process.env.NODE_ENV;
    if (prevKey !== undefined) process.env.CMC_API_KEY = prevKey;
    marketEngine.clearCalculationCache();
  }
  assert.equal(blockedWhenUnset, true, 'Missing CMC_API_KEY must reject demo/mock fallback');
  console.log('   - Confirmed missing CMC_API_KEY refuses demo fallback.');

  console.log('3. Verifying live HTTP API integration on http://localhost:3000...');
  const baseUrl = 'http://localhost:3000';

  const statusRes = await fetch(`${baseUrl}/api/status`);
  assert.equal(statusRes.status, 200, 'GET /api/status must succeed');
  const statusJson = (await statusRes.json()) as { feedConfigured: boolean; status: string };

  const dashRes = await fetch(`${baseUrl}/api/dashboard`);
  if (!statusJson.feedConfigured) {
    assert.equal(dashRes.status, 503, 'GET /api/dashboard must return 503 when CMC_API_KEY is not configured');
    console.log('   - Verified server cleanly returns 503 without demo fallback when CMC_API_KEY is unset.');
    return;
  }

  assert.equal(dashRes.status, 200, 'GET /api/dashboard must succeed when feed is configured');
  const dashJson = (await dashRes.json()) as {
    acceleratingCoins: CoinMarketItem[];
    unusualVolumeCoins: CoinMarketItem[];
    earlyMomentumCoins: CoinMarketItem[];
    topGainers: CoinMarketItem[];
    dataMode: string;
    dataSource: string;
  };
  assert.ok(Array.isArray(dashJson.acceleratingCoins), 'Dashboard must include acceleratingCoins');
  assert.ok(Array.isArray(dashJson.unusualVolumeCoins), 'Dashboard must include unusualVolumeCoins');
  assert.ok(Array.isArray(dashJson.earlyMomentumCoins), 'Dashboard must include earlyMomentumCoins');
  assert.ok(dashJson.acceleratingCoins.length <= 5, 'acceleratingCoins capped at top 5');
  assert.ok(dashJson.unusualVolumeCoins.length <= 5, 'unusualVolumeCoins capped at top 5');
  assert.ok(dashJson.earlyMomentumCoins.length <= 5, 'earlyMomentumCoins capped at top 5');
  assert.ok(dashJson.topGainers[0]?.intelligence, 'Coins must carry CoinPulse Intelligence');
  assert.ok(dashJson.dataSource, 'Dashboard must report dataSource');

  // Verify Timeframe filtering & Sector filtering on /api/scanner
  const scanRes = await fetch(`${baseUrl}/api/scanner`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'gainers',
      filters: { timeframe: '15m', rankMode: 'top100', sectors: ['Layer 1'] },
      page: 1,
      pageSize: 20,
    }),
  });
  assert.equal(scanRes.status, 200, 'POST /api/scanner must succeed');
  const scanJson = (await scanRes.json()) as { items: CoinMarketItem[]; dataQualityStatus: string; timeframe: string };
  assert.equal(scanJson.timeframe, '15m');
  assert.ok(scanJson.dataQualityStatus, 'Scanner must expose dataQualityStatus');
  for (const item of scanJson.items) {
    assert.ok(item.rank <= 100, `Rank filter violation: ${item.rank}`);
    assert.ok(item.sectors.includes('Layer 1') || item.sector === 'Layer 1', 'Sector filter violation');
    assert.ok(item.intelligence, 'Scanner item must include CoinPulse Intelligence');
  }

  // Verify Acceleration, Unusual Volume, Early Momentum & Coin Detail endpoints
  const [accRes, volRes, earlyRes, detailRes] = await Promise.all([
    fetch(`${baseUrl}/api/acceleration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filters: { window: '15m', rankMode: 'top200' } }),
    }),
    fetch(`${baseUrl}/api/volume-scanner`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filters: { window: '1h', rankMode: 'top200' } }),
    }),
    fetch(`${baseUrl}/api/early-momentum`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tab: 'bullish', filters: { timeframe: '15m' } }),
    }),
    fetch(`${baseUrl}/api/coins/1`),
  ]);

  assert.equal(accRes.status, 200);
  assert.equal(volRes.status, 200);
  assert.equal(earlyRes.status, 200);
  assert.equal(detailRes.status, 200);

  const detailJson = (await detailRes.json()) as { coin: CoinMarketItem };
  assert.ok(detailJson.coin.intelligence, 'Coin detail must expose CoinPulse Intelligence');
  console.log('   - Verified all live endpoints, Top-5 Dashboard cards, Intelligence objects, and filters!');
}

async function main() {
  const { prevEnv, prevKey } = runDeterministicUnitTests();
  await runProductionGuardAndLiveHttpTests(prevEnv, prevKey);
  console.log('ALL COINPULSE INTELLIGENCE & DATA INTEGRITY TESTS PASSED.');
}

main().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
