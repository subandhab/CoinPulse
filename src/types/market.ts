export type TimeframeKey =
  | '5m'
  | '10m'
  | '15m'
  | '20m'
  | '30m'
  | '45m'
  | '1h'
  | '1h30m'
  | '2h'
  | '2h30m'
  | '3h'
  | '4h'
  | '6h'
  | '8h'
  | '12h'
  | '24h'
  | '2d'
  | '3d'
  | '5d'
  | '7d'
  | '2w'
  | '3w'
  | '4w';

export interface TimeframeOption {
  key: TimeframeKey;
  label: string;
  shortLabel: string;
  group: 'Minutes' | 'Hours' | 'Days' | 'Weeks';
  minutes: number;
}

export const TIMEFRAME_OPTIONS: TimeframeOption[] = [
  // Minutes
  { key: '5m', label: '5 minutes', shortLabel: '5m', group: 'Minutes', minutes: 5 },
  { key: '10m', label: '10 minutes', shortLabel: '10m', group: 'Minutes', minutes: 10 },
  { key: '15m', label: '15 minutes', shortLabel: '15m', group: 'Minutes', minutes: 15 },
  { key: '20m', label: '20 minutes', shortLabel: '20m', group: 'Minutes', minutes: 20 },
  { key: '30m', label: '30 minutes', shortLabel: '30m', group: 'Minutes', minutes: 30 },
  { key: '45m', label: '45 minutes', shortLabel: '45m', group: 'Minutes', minutes: 45 },
  // Hours
  { key: '1h', label: '1 hour', shortLabel: '1h', group: 'Hours', minutes: 60 },
  { key: '1h30m', label: '1 hour 30 minutes', shortLabel: '1h 30m', group: 'Hours', minutes: 90 },
  { key: '2h', label: '2 hours', shortLabel: '2h', group: 'Hours', minutes: 120 },
  { key: '2h30m', label: '2 hours 30 minutes', shortLabel: '2h 30m', group: 'Hours', minutes: 150 },
  { key: '3h', label: '3 hours', shortLabel: '3h', group: 'Hours', minutes: 180 },
  { key: '4h', label: '4 hours', shortLabel: '4h', group: 'Hours', minutes: 240 },
  { key: '6h', label: '6 hours', shortLabel: '6h', group: 'Hours', minutes: 360 },
  { key: '8h', label: '8 hours', shortLabel: '8h', group: 'Hours', minutes: 480 },
  { key: '12h', label: '12 hours', shortLabel: '12h', group: 'Hours', minutes: 720 },
  // Days
  { key: '24h', label: '24 hours', shortLabel: '24h', group: 'Days', minutes: 1440 },
  { key: '2d', label: '2 days', shortLabel: '2d', group: 'Days', minutes: 2880 },
  { key: '3d', label: '3 days', shortLabel: '3d', group: 'Days', minutes: 4320 },
  { key: '5d', label: '5 days', shortLabel: '5d', group: 'Days', minutes: 7200 },
  { key: '7d', label: '7 days', shortLabel: '7d', group: 'Days', minutes: 10080 },
  // Weeks
  { key: '2w', label: '2 weeks', shortLabel: '2w', group: 'Weeks', minutes: 20160 },
  { key: '3w', label: '3 weeks', shortLabel: '3w', group: 'Weeks', minutes: 30240 },
  { key: '4w', label: '4 weeks', shortLabel: '4w', group: 'Weeks', minutes: 40320 },
];

export const ALL_SECTORS = [
  'Meme Coins',
  'DeFi',
  'Real World Assets (RWA)',
  'GameFi',
  'AI & Big Data',
  'Layer 1',
  'Layer 2',
  'NFT',
  'Metaverse',
  'Gaming',
  'DePIN',
  'Infrastructure',
  'Oracle',
  'Payments',
  'Exchange Tokens',
  'Stablecoins',
  'Privacy Coins',
  'Web3',
  'Storage',
  'SocialFi',
  'Liquid Staking',
  'Cross-chain',
  'Launchpad',
] as const;

export type SectorName = (typeof ALL_SECTORS)[number];

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'BTC' | 'ETH';

export type DataProvider = 'coinmarketcap';

export type ConnectionStatus = 'connected' | 'cached' | 'updating' | 'delayed' | 'disconnected';

export type MomentumLabel =
  | 'Very Strong Bullish Momentum'
  | 'Strong Bullish Momentum'
  | 'Moderate Bullish Momentum'
  | 'Neutral'
  | 'Moderate Bearish Momentum'
  | 'Strong Bearish Momentum'
  | 'Very Strong Bearish Momentum'
  | 'Insufficient Data';

export interface MomentumBreakdown {
  priceMomentumFactor: number; // 0-100 normalized
  accelerationFactor: number; // 0-100 normalized
  volumeExpansionFactor: number; // 0-100 normalized
  liquidityTierFactor: number; // 0-100 normalized
  consistencyFactor: number; // 0-100 normalized
  hasSufficientHistory: boolean;
  notes: string;
}

export type AccelerationWindow = '5m' | '10m' | '15m' | '30m' | '1h' | '4h' | '24h';

export const ACCELERATION_WINDOWS: Array<{ key: AccelerationWindow; label: string; minutes: number }> = [
  { key: '5m', label: '5 minutes', minutes: 5 },
  { key: '10m', label: '10 minutes', minutes: 10 },
  { key: '15m', label: '15 minutes', minutes: 15 },
  { key: '30m', label: '30 minutes', minutes: 30 },
  { key: '1h', label: '1 hour', minutes: 60 },
  { key: '4h', label: '4 hours', minutes: 240 },
  { key: '24h', label: '24 hours', minutes: 1440 },
];

export type AccelerationCategory =
  | 'Strong Bullish Acceleration'
  | 'Early Bullish Acceleration'
  | 'Strong Bearish Acceleration'
  | 'Early Bearish Acceleration'
  | 'Decelerating'
  | 'Neutral'
  | 'Insufficient history';

export interface AccelerationData {
  window: AccelerationWindow;
  previousReturnPct: number | null;
  currentReturnPct: number | null;
  accelerationPp: number | null; // Current Window Return - Previous Window Return (percentage points)
  category: AccelerationCategory;
  direction: 'Bullish' | 'Bearish' | 'Neutral' | 'Insufficient history';
  prevWindowStartUtc: string | null;
  midPointUtc: string | null;
  currentPriceUtc: string;
  status: 'valid' | 'insufficient_history' | 'stale_or_duplicate';
}

export type VolumeWindow = '5m' | '10m' | '15m' | '30m' | '1h' | '4h' | '12h' | '24h' | '7d';

export const VOLUME_WINDOWS: Array<{ key: VolumeWindow; label: string; minutes: number }> = [
  { key: '5m', label: '5 minutes', minutes: 5 },
  { key: '10m', label: '10 minutes', minutes: 10 },
  { key: '15m', label: '15 minutes', minutes: 15 },
  { key: '30m', label: '30 minutes', minutes: 30 },
  { key: '1h', label: '1 hour', minutes: 60 },
  { key: '4h', label: '4 hours', minutes: 240 },
  { key: '12h', label: '12 hours', minutes: 720 },
  { key: '24h', label: '24 hours', minutes: 1440 },
  { key: '7d', label: '7 days', minutes: 10080 },
];

export type VolumeDetectionLevel =
  | 'Normal Volume'
  | 'Elevated Volume'
  | 'High Volume'
  | 'Unusual Volume'
  | 'Extreme Volume'
  | 'Insufficient volume history';

export type VolumePatternClassification =
  | 'Bullish Volume Expansion'
  | 'Bearish Volume Expansion'
  | 'Positive Volume Divergence'
  | 'Weakening Volume'
  | 'Balanced Participation'
  | 'Insufficient volume history';

export interface VolumeThresholds {
  elevatedMin: number; // default 1.5x
  highMin: number;     // default 2.0x
  unusualMin: number;  // default 3.0x
  extremeMin: number;  // default 5.0x
}

export interface UnusualVolumeData {
  window: VolumeWindow;
  currentWindowVolume: number | null;
  previousWindowVolume: number | null;
  averageHistoricalVolume: number | null;
  volumeRatio: number | null;
  volumeIncreasePct: number | null;
  volumeAnomalyScore: number | null;
  priceChangePct: number | null;
  detectionLevel: VolumeDetectionLevel;
  patternClassification: VolumePatternClassification;
  priceVolumeObservation: string;
  sampleCount: number;
  sameTimeOfDayUsed: boolean;
  dataSourceType: 'ohlcv' | 'snapshots' | 'insufficient';
  status: 'valid' | 'insufficient_history';
}

export type EarlyMomentumClassification =
  | 'Strong Developing Bullish Momentum'
  | 'Emerging Bullish Momentum'
  | 'Strong Developing Bearish Momentum'
  | 'Emerging Bearish Momentum'
  | 'Momentum Weakening'
  | 'Neutral'
  | 'Insufficient Data';

export type LiquidityStatus = 'High Liquidity' | 'Adequate Liquidity' | 'Low Liquidity';

export interface EarlyMomentumBreakdown {
  accelerationPts: number;       // max 25
  volumeExpansionPts: number;    // max 25
  shortTermMomentumPts: number;  // max 20
  relativeSectorPts: number;     // max 10
  consistencyPts: number;        // max 10
  liquidityPts: number;          // max 10
}

export interface EarlyMomentumPriceStructure {
  status: 'ohlcv_verified' | 'unavailable';
  smaShort: number | null;
  smaLong: number | null;
  recentHigh: number | null;
  recentLow: number | null;
  structureLabel: 'Potential Breakout' | 'Potential Breakdown' | 'Above Short MA' | 'Below Short MA' | 'Consolidating' | 'OHLCV Unavailable';
}

export interface EarlyMomentumData {
  earlyBullishScore: number | null;
  earlyBearishScore: number | null;
  classification: EarlyMomentumClassification;
  dominantDirection: 'Bullish' | 'Bearish' | 'Neutral' | 'Insufficient Data';
  change5m: number | null;
  change10m: number | null;
  change15m: number | null;
  change30m: number | null;
  change1h: number | null;
  accelerationPp: number | null;
  volumeRatio: number | null;
  relativeSectorPct: number | null;
  relativeMarketPct: number | null;
  consistencyLabel: 'Consistent Bullish' | 'Consistent Bearish' | 'Mixed / Reversal' | 'Weakening' | 'Insufficient';
  liquidityStatus: LiquidityStatus;
  bullishBreakdown: EarlyMomentumBreakdown;
  bearishBreakdown: EarlyMomentumBreakdown;
  priceStructure: EarlyMomentumPriceStructure;
  detectionReasons: string[];
  isStaleData: boolean;
  staleNote: string | null;
  detectedAtUtc: string;
  status: 'valid' | 'insufficient_data';
}

export type DataQualityStatus = 'Live' | 'Cached' | 'Stale' | 'Insufficient Data';

export type CoinPulseIntelligenceClassification =
  | 'Bullish Momentum + High Volume'
  | 'Bullish Acceleration + Volume Expansion'
  | 'Emerging Bullish Momentum'
  | 'Bearish Momentum + High Volume'
  | 'Bearish Acceleration + Volume Expansion'
  | 'Emerging Bearish Momentum'
  | 'Momentum Weakening'
  | 'Neutral';

export interface CoinPulseIntelligenceData {
  classification: CoinPulseIntelligenceClassification;
  momentumDirection: 'Bullish' | 'Bearish' | 'Neutral';
  accelerationStatus: AccelerationCategory;
  volumeStatus: VolumeDetectionLevel;
  earlyMomentumScore: number | null;
  earlyBullishScore: number | null;
  earlyBearishScore: number | null;
  earlyClassification: EarlyMomentumClassification;
  liquidityStatus: LiquidityStatus;
  dataFreshness: 'Live' | 'Cached' | 'Stale';
  dataQualityStatus: DataQualityStatus;
  dataSource: 'CoinPulse Market Engine';
  timeframe: string;
  lastUpdatedUtc: string;
  isStaleData: boolean;
  staleNote: string | null;
  underlyingMetrics: {
    priceChangePct: number | null;
    accelerationPp: number | null;
    volumeRatio: number | null;
    volumeMarketCapRatioPct: number;
    bullishScore: number | null;
    bearishScore: number | null;
  };
}

export interface CoinMarketItem {
  id: number; // CMC Coin ID
  rank: number;
  name: string;
  symbol: string;
  slug: string;
  logo: string;
  price: number;
  marketCap: number;
  fdv: number | null;
  volume24h: number;
  volumeChange24h: number | null;
  volumeMarketCapRatio: number;
  circulatingSupply: number;
  totalSupply: number | null;
  maxSupply: number | null;
  ath: number | null;
  atl: number | null;
  sector: string;
  sectors: string[];
  tags: string[];
  numMarketPairs: number | null;
  isStablecoin: boolean;
  isWrapped: boolean;
  isActive: boolean;
  percentChange5m: number | null;
  percentChange1h: number | null;
  percentChange24h: number | null;
  percentChange7d: number | null;
  percentChange30d: number | null;
  selectedTimeframeChangePct: number | null;
  selectedTimeframeAbsChange: number | null;
  selectedTimeframeStatus:
    | 'live_cmc'
    | 'snapshot'
    | 'cmc_historical'
    | 'collecting_data'
    | 'insufficient_history';
  selectedTimeframeBaselinePrice: number | null;
  selectedTimeframeBaselineAt: string | null;
  bullishScore: number | null;
  bearishScore: number | null;
  momentumStatus: MomentumLabel;
  momentumBreakdown: MomentumBreakdown | null;
  acceleration?: AccelerationData;
  unusualVolume?: UnusualVolumeData;
  earlyMomentum?: EarlyMomentumData;
  intelligence?: CoinPulseIntelligenceData;
  lastUpdated: string;
  dataSource: 'coinmarketcap';
}

export interface GlobalMetrics {
  totalMarketCap: number;
  totalVolume24h: number;
  marketCapChange24h: number;
  volumeChange24h: number;
  totalCryptocurrencies: number;
  btcDominance: number;
  ethDominance: number;
  sentimentLabel: 'Bullish' | 'Moderately Bullish' | 'Neutral' | 'Moderately Bearish' | 'Bearish';
  gainingCount: number;
  losingCount: number;
  flatCount: number;
  strongestSector: { name: string; avgChange24h: number } | null;
  weakestSector: { name: string; avgChange24h: number } | null;
  lastUpdated: string;
  dataMode: 'live' | 'cached' | 'stale';
  provider: DataProvider;
}

export interface MarketOverviewPoint {
  timestamp: string;
  label: string;
  totalMarketCap: number;
  volume24h: number;
  btcDominance: number;
  breadthRatio: number;
}

export interface SectorSummary {
  name: string;
  coinCount: number;
  totalMarketCap: number;
  totalVolume24h: number;
  avgChange1h: number;
  avgChange24h: number;
  avgChange7d: number;
  topCoin: {
    id: number;
    name: string;
    symbol: string;
    price: number;
    change24h: number;
    logo: string;
  } | null;
  worstCoin: {
    id: number;
    name: string;
    symbol: string;
    price: number;
    change24h: number;
    logo: string;
  } | null;
  bullishMomentumScore: number;
  bearishMomentumScore: number;
  source: 'cmc_categories' | 'cmc_tags_aggregated';
}

export interface CoinCandlePoint {
  timestamp: string;
  label: string;
  price: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  source: 'cmc_ohlcv' | 'cmc_historical' | 'snapshot';
}

export interface CoinDetailResponse {
  coin: CoinMarketItem;
  description: string;
  website: string | null;
  explorer: string | null;
  sectorPeers: CoinMarketItem[];
  sectorAvgChange24h: number;
  snapshotCount: number;
  earliestSnapshotAt: string | null;
  timeframeChanges: Record<
    TimeframeKey,
    {
      pct: number | null;
      abs: number | null;
      status: CoinMarketItem['selectedTimeframeStatus'];
      baselineAt: string | null;
    }
  >;
  unusualVolumeWindows?: Record<VolumeWindow, UnusualVolumeData>;
  earlyMomentum?: EarlyMomentumData;
}

export interface ApiDiagnosticEntry {
  endpoint: string;
  purpose: string;
  lastSuccessfulRequest: string | null;
  responseTimestamp: string | null;
  httpStatus: number | null;
  recordCount: number;
  dataSource: 'CoinPulse Market Engine';
  cacheStatus: 'HIT' | 'MISS' | 'STALE' | 'ERROR';
  latencyMs: number | null;
  errorMessage?: string;
}

export interface MarketCapThresholds {
  microMax: number; // default 50M
  smallMax: number; // default 500M
  midMax: number; // default 10B
}

export interface AccelerationFilters {
  rankMode: 'top100' | 'top200' | 'top300' | 'top400' | 'top500' | 'top750' | 'top1000' | 'custom';
  rankMin: number;
  rankMax: number;
  window: AccelerationWindow;
  minAccelerationPp: number;
  sector: string;
  minMarketCap: number | null;
  minVolume24h: number | null;
  minLiquidityRatio: number | null; // min Vol/MCap ratio
  direction: 'all' | 'bullish' | 'bearish';
  category: 'all' | AccelerationCategory;
}

export interface UnusualVolumeFilters {
  rankMode: 'top100' | 'top200' | 'top300' | 'top400' | 'top500' | 'top750' | 'top1000' | 'custom';
  rankMin: number;
  rankMax: number;
  window: VolumeWindow;
  minVolumeRatio: number | null;
  customMinWindowVolume: number | null;
  minVolume24h: number | null;
  minMarketCap: number | null;
  sector: string;
  patternFilter:
    | 'all'
    | 'bullish_expansion'
    | 'bearish_expansion'
    | 'positive_divergence'
    | 'extreme_volume'
    | 'weakening_volume';
  thresholds?: VolumeThresholds;
}

export interface EarlyMomentumFilters {
  rankMode: 'top100' | 'top200' | 'top300' | 'top400' | 'top500' | 'top750' | 'top1000' | 'custom';
  rankMin: number;
  rankMax: number;
  timeframe: '5m' | '10m' | '15m' | '30m' | '1h';
  sectors: string[];
  marketCapTier: 'all' | 'micro' | 'small' | 'mid' | 'large' | 'custom';
  marketCapMin: number | null;
  marketCapMax: number | null;
  minVolume24h: number | null;
  minVolumeRatio: number | null;
  minEarlyScore: number | null;
  liquidityTier: 'all' | 'adequate' | 'high';
  minVolMcapRatio: number | null;
  directionFilter: 'tab' | 'all' | 'bullish' | 'bearish';
  classificationFilter:
    | 'all'
    | 'strong_bullish'
    | 'emerging_bullish'
    | 'strong_bearish'
    | 'emerging_bearish'
    | 'weakening';
  excludeStablecoins: boolean;
  excludeWrapped: boolean;
  minPriceMovePct: number | null;
  maxPriceMovePct: number | null;
  search: string;
}

export interface EarlyMomentumPreset {
  id: string;
  name: string;
  tab: 'bullish' | 'bearish';
  filters: EarlyMomentumFilters;
  createdAt: string;
}

export interface ScannerFilters {
  rankMode: 'top100' | 'top200' | 'top300' | 'top400' | 'top500' | 'top750' | 'top1000' | 'custom';
  rankMin: number;
  rankMax: number;
  timeframe: TimeframeKey;
  sectors: string[];
  marketCapTier: 'all' | 'micro' | 'small' | 'mid' | 'large' | 'custom';
  marketCapMin: number | null;
  marketCapMax: number | null;
  volumePreset: 'all' | '100k' | '500k' | '1m' | '5m' | '10m' | '50m' | '100m' | 'custom';
  volumeMin: number | null;
  volumeMax: number | null;
  changePreset: 'all' | '1' | '2' | '3' | '5' | '10' | 'custom';
  changeMin: number | null;
  changeMax: number | null;
  minVolMcapRatio: number | null;
  minMarketPairs: number | null;
  excludeStablecoins: boolean;
  excludeWrapped: boolean;
  excludeInactive: boolean;
  excludeLowLiquidity: boolean;
  search: string;
  accelWindow?: AccelerationWindow;
  minAccelerationPp?: number | null;
  accelCategory?: 'all' | 'strong_bullish' | 'early_bullish' | 'strong_bearish' | 'early_bearish';
  volumeWindow?: VolumeWindow;
  minVolumeRatio?: number | null;
  volumePatternFilter?: UnusualVolumeFilters['patternFilter'];
  minEarlyScore?: number | null;
  sortBy:
    | 'change_desc'
    | 'change_asc'
    | 'volume_desc'
    | 'vol_ratio_desc'
    | 'market_cap_desc'
    | 'vol_mcap_desc'
    | 'bullish_desc'
    | 'bearish_desc'
    | 'early_bullish_desc'
    | 'early_bearish_desc'
    | 'accel_desc'
    | 'accel_asc'
    | 'rank_asc';
}

export interface FilterPreset {
  id: string;
  name: string;
  mode: 'gainers' | 'losers' | 'markets';
  filters: ScannerFilters;
  createdAt: string;
}

export interface Watchlist {
  id: string;
  name: string;
  coinIds: number[];
  createdAt: string;
}

export type AlertConditionType =
  | 'pct_above'
  | 'pct_below'
  | 'price_above'
  | 'price_below'
  | 'volume_above'
  | 'bullish_score_above'
  | 'bearish_score_above';

export interface AlertRule {
  id: string;
  coinId: number;
  coinSymbol: string;
  coinName: string;
  conditionType: AlertConditionType;
  threshold: number;
  timeframe: TimeframeKey;
  enabled: boolean;
  cooldownMinutes: number;
  lastTriggeredAt: string | null;
  lastTriggeredValue: number | null;
  createdAt: string;
}

export interface TriggeredAlert {
  id: string;
  ruleId: string;
  coinId: number;
  coinSymbol: string;
  coinName: string;
  conditionType: AlertConditionType;
  threshold: number;
  actualValue: number;
  timeframe: TimeframeKey;
  message: string;
  triggeredAt: string;
  read: boolean;
}

export interface UserSession {
  userId: string;
  email: string;
  name: string;
  createdAt: string;
}
