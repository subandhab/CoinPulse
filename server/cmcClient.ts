import type { ApiDiagnosticEntry, CoinCandlePoint, GlobalMetrics, SectorSummary } from '../src/types/market.ts';
import { ALL_SECTORS } from '../src/types/market.ts';

const CMC_BASE_URL = 'https://pro-api.coinmarketcap.com';

interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
  expiresAt: number;
}

export interface NormalizedRawCoin {
  id: number;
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
  percentChange1h: number | null;
  percentChange24h: number | null;
  percentChange7d: number | null;
  percentChange30d: number | null;
  lastUpdated: string;
  dataSource: 'coinmarketcap';
}

const TAG_TO_SECTOR_RULES: Array<[RegExp, string]> = [
  [/meme|dog-themed|frog|pepe/i, 'Meme Coins'],
  [/real-world-assets|rwa|tokenized/i, 'Real World Assets (RWA)'],
  [/ai-big-data|generative-ai|artificial-intelligence/i, 'AI & Big Data'],
  [/depin|iot|distributed-computing/i, 'DePIN'],
  [/liquid-staking/i, 'Liquid Staking'],
  [/gamefi|play-to-earn/i, 'GameFi'],
  [/gaming|esports/i, 'Gaming'],
  [/metaverse/i, 'Metaverse'],
  [/nft|collectibles/i, 'NFT'],
  [/oracle/i, 'Oracle'],
  [/layer-2|rollup|zero-knowledge-proofs/i, 'Layer 2'],
  [/layer-1|smart-contracts|pos|pow/i, 'Layer 1'],
  [/defi|dex|lending|yield|dao|amm/i, 'DeFi'],
  [/stablecoin/i, 'Stablecoins'],
  [/privacy/i, 'Privacy Coins'],
  [/storage|filesharing/i, 'Storage'],
  [/socialfi|social/i, 'SocialFi'],
  [/cross-chain|interoperability|bridge/i, 'Cross-chain'],
  [/launchpad|ido/i, 'Launchpad'],
  [/centralized-exchange|exchange-token|discount-token/i, 'Exchange Tokens'],
  [/payments|medium-of-exchange/i, 'Payments'],
  [/web3|identity/i, 'Web3'],
  [/infrastructure|modular|data-availability/i, 'Infrastructure'],
];

export function mapTagsToSectors(tags: string[], symbol: string, name: string): { primary: string; all: string[]; isStablecoin: boolean; isWrapped: boolean } {
  const matched = new Set<string>();
  const joined = tags.join(' ');
  for (const [regex, sector] of TAG_TO_SECTOR_RULES) {
    if (regex.test(joined)) {
      matched.add(sector);
    }
  }

  const lowerName = name.toLowerCase();
  const upperSym = symbol.toUpperCase();
  const isStablecoin =
    matched.has('Stablecoins') ||
    ['USDT', 'USDC', 'DAI', 'FDUSD', 'TUSD', 'USDE', 'USDD', 'PYUSD', 'FRAX', 'GUSD'].includes(upperSym);
  const isWrapped =
    tags.some((t) => /wrapped/i.test(t)) ||
    lowerName.startsWith('wrapped ') ||
    /^W(BTC|ETH|SOL|BNB|AVAX|MATIC)$/i.test(upperSym);

  if (isStablecoin) matched.add('Stablecoins');
  if (matched.size === 0) matched.add('Infrastructure');

  const all = Array.from(matched).filter((s) => (ALL_SECTORS as readonly string[]).includes(s));
  const primary = all[0] || 'Infrastructure';
  return { primary, all: all.length > 0 ? all : [primary], isStablecoin, isWrapped };
}

class CoinMarketCapClient {
  private cache = new Map<string, CacheEntry<unknown>>();
  private inflight = new Map<string, Promise<unknown>>();
  private diagnostics = new Map<string, ApiDiagnosticEntry>();

  constructor() {
    this.initDiagnostics();
  }

  private initDiagnostics() {
    const specs: Array<[string, string]> = [
      ['GET /v1/cryptocurrency/listings/latest', 'Latest market listings, rankings, prices, market cap, volume, % changes'],
      ['GET /v2/cryptocurrency/quotes/latest', 'Batch cryptocurrency quotes by CMC ID'],
      ['GET /v1/cryptocurrency/map', 'Stable CMC IDs and symbol mapping'],
      ['GET /v2/cryptocurrency/info', 'Coin logos, descriptions, website URLs, tags and metadata'],
      ['GET /v1/cryptocurrency/categories', 'Cryptocurrency sectors and category aggregates'],
      ['GET /v1/cryptocurrency/category', 'Coins belonging to a selected category'],
      ['GET /v1/cryptocurrency/trending/gainers-losers', 'CMC trending gainers and losers'],
      ['GET /v3/cryptocurrency/quotes/historical', 'Historical price quotes (plan-dependent)'],
      ['GET /v2/cryptocurrency/ohlcv/historical', 'Historical OHLCV candles for charts (plan-dependent)'],
      ['GET /v1/global-metrics/quotes/latest', 'Global market cap, 24h volume, BTC/ETH dominance'],
    ];
    for (const [endpoint, purpose] of specs) {
      this.diagnostics.set(endpoint, {
        endpoint,
        purpose,
        lastSuccessfulRequest: null,
        responseTimestamp: null,
        httpStatus: null,
        recordCount: 0,
        dataSource: 'CoinPulse Market Engine',
        cacheStatus: 'MISS',
        latencyMs: null,
      });
    }
  }

  private getApiKey(): string {
    return (process.env.CMC_API_KEY || process.env.COINMARKETCAP_API_KEY || '').trim();
  }

  public isConfigured(): boolean {
    return this.getApiKey().length > 0;
  }

  public getDiagnostics(): ApiDiagnosticEntry[] {
    return Array.from(this.diagnostics.values());
  }

  private updateDiag(endpoint: string, partial: Partial<ApiDiagnosticEntry>) {
    const existing = this.diagnostics.get(endpoint) || {
      endpoint,
      purpose: '',
      lastSuccessfulRequest: null,
      responseTimestamp: null,
      httpStatus: null,
      recordCount: 0,
      dataSource: 'CoinPulse Market Engine' as const,
      cacheStatus: 'MISS' as const,
      latencyMs: null,
    };
    this.diagnostics.set(endpoint, { ...existing, ...partial });
  }

  private async request<T>(
    diagKey: string,
    path: string,
    params: Record<string, string | number | undefined>,
    ttlMs: number
  ): Promise<{ data: T; cacheStatus: 'HIT' | 'MISS' | 'STALE' }> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('CMC_API_KEY is not configured');
    }

    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    const cacheKey = `${path}?${qs.toString()}`;
    const now = Date.now();
    const cached = this.cache.get(cacheKey) as CacheEntry<T> | undefined;

    if (cached && cached.expiresAt > now) {
      this.updateDiag(diagKey, { cacheStatus: 'HIT' });
      return { data: cached.data, cacheStatus: 'HIT' };
    }

    const existingInflight = this.inflight.get(cacheKey) as Promise<{ data: T; cacheStatus: 'HIT' | 'MISS' | 'STALE' }> | undefined;
    if (existingInflight) {
      return existingInflight;
    }

    const fetchPromise = (async (): Promise<{ data: T; cacheStatus: 'HIT' | 'MISS' | 'STALE' }> => {
      const url = `${CMC_BASE_URL}${path}${qs.toString() ? `?${qs.toString()}` : ''}`;
      let attempt = 0;
      const maxAttempts = 3;
      let lastErr: Error | null = null;

      while (attempt < maxAttempts) {
        const started = Date.now();
        try {
          const response = await fetch(url, {
            method: 'GET',
            headers: {
              'X-CMC_PRO_API_KEY': apiKey,
              Accept: 'application/json',
            },
          });

          const latencyMs = Date.now() - started;

          if (response.status === 429 || response.status >= 500) {
            attempt++;
            const retryAfterSec = Number(response.headers.get('retry-after') || '0');
            const backoffMs = retryAfterSec > 0 ? retryAfterSec * 1000 : 500 * Math.pow(2, attempt);
            if (attempt < maxAttempts) {
              await new Promise((r) => setTimeout(r, backoffMs));
              continue;
            }
          }

          const rawBody = await response.text();
          let payload: {
            status?: { error_code?: number; error_message?: string; timestamp?: string };
            data?: T;
          } | null = null;
          try {
            payload = rawBody ? JSON.parse(rawBody) : null;
          } catch {
            payload = null;
          }

          if (!response.ok || !payload || payload.data === undefined) {
            const msg = payload?.status?.error_message || `HTTP ${response.status}`;
            this.updateDiag(diagKey, {
              httpStatus: response.status,
              cacheStatus: 'ERROR',
              latencyMs,
              responseTimestamp: new Date().toISOString(),
              errorMessage: msg,
            });
            throw new Error(`CMC API error (${response.status}): ${msg}`);
          }

          const recordCount = Array.isArray(payload.data)
            ? payload.data.length
            : typeof payload.data === 'object' && payload.data !== null
            ? Object.keys(payload.data).length
            : 1;

          const nowIso = new Date().toISOString();
          this.updateDiag(diagKey, {
            lastSuccessfulRequest: nowIso,
            responseTimestamp: payload.status?.timestamp || nowIso,
            httpStatus: response.status,
            recordCount,
            dataSource: 'CoinPulse Market Engine',
            cacheStatus: 'MISS',
            latencyMs,
            errorMessage: undefined,
          });

          this.cache.set(cacheKey, {
            data: payload.data,
            fetchedAt: Date.now(),
            expiresAt: Date.now() + ttlMs,
          });

          return { data: payload.data, cacheStatus: 'MISS' };
        } catch (err) {
          lastErr = err instanceof Error ? err : new Error(String(err));
          attempt++;
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
          }
        }
      }

      // If stale cache exists on upstream failure, return stale cleanly
      if (cached) {
        this.updateDiag(diagKey, { cacheStatus: 'STALE', errorMessage: lastErr?.message });
        return { data: cached.data, cacheStatus: 'STALE' };
      }

      throw lastErr || new Error('CoinMarketCap API request failed');
    })();

    this.inflight.set(cacheKey, fetchPromise);
    try {
      return await fetchPromise;
    } finally {
      this.inflight.delete(cacheKey);
    }
  }

  public async getListingsLatest(limit = 500): Promise<{ coins: NormalizedRawCoin[]; cacheStatus: 'HIT' | 'MISS' | 'STALE' }> {
    // CMC Pro standard listings endpoint is /v1/cryptocurrency/listings/latest (with v3 alias support if plan enables it)
    const { data, cacheStatus } = await this.request<Array<Record<string, unknown>>>(
      'GET /v1/cryptocurrency/listings/latest',
      '/v1/cryptocurrency/listings/latest',
      { start: 1, limit: Math.min(limit, 1000), convert: 'USD' },
      60_000
    );

    const coins: NormalizedRawCoin[] = (data || []).map((item) => {
      const id = Number(item.id);
      const symbol = String(item.symbol || '');
      const name = String(item.name || '');
      const tags = Array.isArray(item.tags) ? item.tags.map(String) : [];
      const sectorInfo = mapTagsToSectors(tags, symbol, name);
      const quoteObj = (item.quote as Record<string, Record<string, unknown>> | undefined)?.USD || {};

      return {
        id,
        rank: Number(item.cmc_rank || 0),
        name,
        symbol,
        slug: String(item.slug || symbol.toLowerCase()),
        logo: `https://s2.coinmarketcap.com/static/img/coins/64x64/${id}.png`,
        price: Number(quoteObj.price || 0),
        marketCap: Number(quoteObj.market_cap || 0),
        fdv: quoteObj.fully_diluted_market_cap !== null && quoteObj.fully_diluted_market_cap !== undefined
          ? Number(quoteObj.fully_diluted_market_cap)
          : null,
        volume24h: Number(quoteObj.volume_24h || 0),
        volumeChange24h: quoteObj.volume_change_24h !== null && quoteObj.volume_change_24h !== undefined
          ? Number(quoteObj.volume_change_24h)
          : null,
        circulatingSupply: Number(item.circulating_supply || 0),
        totalSupply: item.total_supply !== null && item.total_supply !== undefined ? Number(item.total_supply) : null,
        maxSupply: item.max_supply !== null && item.max_supply !== undefined ? Number(item.max_supply) : null,
        ath: null,
        atl: null,
        sector: sectorInfo.primary,
        sectors: sectorInfo.all,
        tags,
        numMarketPairs: item.num_market_pairs !== null && item.num_market_pairs !== undefined ? Number(item.num_market_pairs) : null,
        isStablecoin: sectorInfo.isStablecoin,
        isWrapped: sectorInfo.isWrapped,
        isActive: item.is_active === undefined ? true : Number(item.is_active) === 1,
        percentChange1h: quoteObj.percent_change_1h !== null && quoteObj.percent_change_1h !== undefined ? Number(quoteObj.percent_change_1h) : null,
        percentChange24h: quoteObj.percent_change_24h !== null && quoteObj.percent_change_24h !== undefined ? Number(quoteObj.percent_change_24h) : null,
        percentChange7d: quoteObj.percent_change_7d !== null && quoteObj.percent_change_7d !== undefined ? Number(quoteObj.percent_change_7d) : null,
        percentChange30d: quoteObj.percent_change_30d !== null && quoteObj.percent_change_30d !== undefined ? Number(quoteObj.percent_change_30d) : null,
        lastUpdated: String(quoteObj.last_updated || item.last_updated || new Date().toISOString()),
        dataSource: 'coinmarketcap',
      };
    });

    return { coins, cacheStatus };
  }

  public async getGlobalMetrics(): Promise<GlobalMetrics> {
    const { data, cacheStatus } = await this.request<Record<string, unknown>>(
      'GET /v1/global-metrics/quotes/latest',
      '/v1/global-metrics/quotes/latest',
      { convert: 'USD' },
      90_000
    );

    const quoteUsd = (data.quote as Record<string, Record<string, unknown>> | undefined)?.USD || {};
    return {
      totalMarketCap: Number(quoteUsd.total_market_cap || 0),
      totalVolume24h: Number(quoteUsd.total_volume_24h || 0),
      marketCapChange24h: Number(quoteUsd.total_market_cap_yesterday_percentage_change || 0),
      volumeChange24h: Number(quoteUsd.total_volume_24h_yesterday_percentage_change || 0),
      totalCryptocurrencies: Number(data.active_cryptocurrencies || data.total_cryptocurrencies || 0),
      btcDominance: Number(data.btc_dominance || 0),
      ethDominance: Number(data.eth_dominance || 0),
      sentimentLabel: 'Neutral',
      gainingCount: 0,
      losingCount: 0,
      flatCount: 0,
      strongestSector: null,
      weakestSector: null,
      lastUpdated: String(data.last_updated || new Date().toISOString()),
      dataMode: cacheStatus === 'STALE' ? 'stale' : cacheStatus === 'HIT' ? 'cached' : 'live',
      provider: 'coinmarketcap',
    };
  }

  public async getCoinInfo(coinId: number): Promise<{
    description: string;
    website: string | null;
    explorer: string | null;
    logo: string;
    tags: string[];
  } | null> {
    try {
      const { data } = await this.request<Record<string, Record<string, unknown>>>(
        'GET /v2/cryptocurrency/info',
        '/v2/cryptocurrency/info',
        { id: coinId },
        6 * 3600_000
      );
      const entry = data[String(coinId)];
      if (!entry) return null;
      const urls = (entry.urls as Record<string, string[]>) || {};
      return {
        description: String(entry.description || ''),
        website: urls.website?.[0] || null,
        explorer: urls.explorer?.[0] || null,
        logo: String(entry.logo || `https://s2.coinmarketcap.com/static/img/coins/64x64/${coinId}.png`),
        tags: Array.isArray(entry.tags) ? entry.tags.map(String) : [],
      };
    } catch {
      return null;
    }
  }

  public async getCategories(): Promise<SectorSummary[] | null> {
    try {
      const { data } = await this.request<Array<Record<string, unknown>>>(
        'GET /v1/cryptocurrency/categories',
        '/v1/cryptocurrency/categories',
        { limit: 100 },
        300_000
      );
      if (!Array.isArray(data) || data.length === 0) return null;
      return data.slice(0, 25).map((cat) => ({
        name: String(cat.name || 'Other'),
        coinCount: Number(cat.num_tokens || 0),
        totalMarketCap: Number(cat.market_cap || 0),
        totalVolume24h: Number(cat.volume || 0),
        avgChange1h: 0,
        avgChange24h: Number(cat.avg_price_change || 0),
        avgChange7d: 0,
        topCoin: null,
        worstCoin: null,
        bullishMomentumScore: Math.min(100, Math.max(0, Math.round(50 + Number(cat.avg_price_change || 0) * 3))),
        bearishMomentumScore: Math.min(100, Math.max(0, Math.round(50 - Number(cat.avg_price_change || 0) * 3))),
        source: 'cmc_categories',
      }));
    } catch {
      return null;
    }
  }

  public async getCoinOhlcv(coinId: number, range: string): Promise<CoinCandlePoint[] | null> {
    try {
      const interval = range === '5m' || range === '15m' || range === '1h' || range === '4h' ? 'hourly' : 'daily';
      const count = range === '90d' ? 90 : range === '30d' ? 30 : range === '7d' ? 7 : 24;
      const { data } = await this.request<Record<string, unknown>>(
        'GET /v2/cryptocurrency/ohlcv/historical',
        '/v2/cryptocurrency/ohlcv/historical',
        { id: coinId, count, interval, convert: 'USD' },
        300_000
      );
      const quotes = (data.quotes as Array<Record<string, unknown>>) || [];
      if (quotes.length === 0) return null;
      return quotes.map((q) => {
        const usd = (q.quote as Record<string, Record<string, number>>)?.USD || {};
        const ts = String(q.time_close || q.time_open || new Date().toISOString());
        return {
          timestamp: ts,
          label: interval === 'hourly' ? ts.slice(11, 16) : ts.slice(5, 10),
          price: Number(usd.close || 0),
          open: Number(usd.open || 0),
          high: Number(usd.high || 0),
          low: Number(usd.low || 0),
          close: Number(usd.close || 0),
          volume: Number(usd.volume || 0),
          source: 'cmc_ohlcv',
        };
      });
    } catch {
      return null;
    }
  }
}

export const cmcClient = new CoinMarketCapClient();
