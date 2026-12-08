# CoinPulse — Cryptocurrency Momentum Scanner

**Tagline:** Find the Momentum. Discover Your Next Trade.

CoinPulse is a real-time cryptocurrency market intelligence and momentum scanner built for the CoinMarketCap API Hackathon. It enables traders and researchers to discover long and short momentum setups across 24 custom timeframes, 23 cryptocurrency sectors, configurable market capitalization tiers, and transparent quantitative momentum scoring.

---

## Key Features

- **Market Intelligence Dashboard**: Global market cap, 24h volume, listed assets, BTC/ETH dominance, sentiment breadth, interactive overview chart (`1h`, `24h`, `7d`, `30d`), side-by-side Top Gainers & Top Losers, and Trending Coins.
- **All Cryptocurrencies Explorer**: 14-column sortable table with sticky headers, table density toggle, pagination, rank ranges (`Top 100` to `Top 1000` + Custom), and sector/cap/volume/price filters.
- **Gainers & Losers Scanners**: Dedicated Long & Short opportunity scanners with 8 synchronized filter groups:
  1. Market Ranking (`Top 100`–`Top 1000` + Custom start/end rank)
  2. Timeframes (`5m`, `10m`, `15m`, `20m`, `30m`, `45m`, `1h`, `1h30m`, `2h`, `2h30m`, `3h`, `4h`, `6h`, `8h`, `12h`, `24h`, `2d`, `3d`, `5d`, `7d`, `2w`, `3w`, `4w`)
  3. Multi-select Sectors (23 sectors)
  4. Market Capitalization tiers (with configurable thresholds + custom range)
  5. Trading Volume presets & custom range
  6. Minimum Price Change thresholds
  7. Liquidity Filters (Vol/Cap ratio, active market pairs)
  8. Exclusions (stablecoins, wrapped tokens, inactive, low-liquidity) + Save/Load Filter Presets
- **CoinPulse Momentum Score (0–100)**: Transparent Bullish & Bearish scores computed from Price Momentum (35%), Acceleration (20%), Volume Expansion (20%), Liquidity Depth (15%), and Timeframe Consistency (10%).
- **UTC Price Snapshot Engine**: Periodic background snapshot collector computing custom timeframe percentage deltas without ever substituting 1h/24h values when snapshot history is missing.
- **Sector Analytics**: 23-sector heatmap, aggregate cap/volume/performance sorting, and sector constituent drill-down.
- **Individual Coin Analysis**: 8-timeframe interactive price chart (`5m` to `90d`), 24-timeframe performance matrix, momentum factor breakdown, sector peers, and quick watchlist/alert actions.
- **Watchlists & Alert Center**: Multiple named watchlists, price/percentage/volume/momentum alert rules with duplicate-notification cooldowns, browser notifications, and optional user account persistence.
- **API & Snapshot Diagnostics**: Live endpoint health, HTTP status, cache status (`HIT`/`MISS`/`STALE`/`DEMO`), latency, and manual snapshot collection trigger.

---

## Architecture & Technology Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide React
- **Backend**: Node.js (`v22`), Express, TypeScript (`tsx` / native ESM)
- **Persistence**: Atomic file-backed indexed snapshot store (`data/coinpulse-db.json`) + `localStorage` for anonymous visitors + scrypt/HMAC session persistence for registered accounts
- **Primary Data Provider**: CoinMarketCap Pro API (`https://pro-api.coinmarketcap.com`)
- **Secondary Optional Provider**: CoinGecko API (`COINGECKO_API_KEY`, strictly isolated from CMC rankings)

---

## Setup Instructions

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and add your server-side credentials:
   ```env
   CMC_API_KEY=your_coinmarketcap_pro_api_key
   COINGECKO_API_KEY=optional_coingecko_key
   SNAPSHOT_INTERVAL_MS=60000
   SNAPSHOT_RETENTION_HOURS=720
   ```
   > **Security Notice**: `CMC_API_KEY` is read exclusively in `server.ts` / `server/cmcClient.ts` and is never exposed to frontend JavaScript.

3. **Run development server**
   ```bash
   npm run dev
   ```
   The app and API run together on `http://localhost:3000`.

4. **Build for production**
   ```bash
   npm run build
   npm start
   ```

---

## CoinMarketCap API Endpoints Integrated

| Endpoint | Purpose |
| :--- | :--- |
| `GET /v1/cryptocurrency/listings/latest` | Cryptocurrency listings, rankings, price, market cap, volume, % changes |
| `GET /v2/cryptocurrency/quotes/latest` | Batch latest cryptocurrency quotes |
| `GET /v1/cryptocurrency/map` | Stable CMC identifiers and symbols |
| `GET /v2/cryptocurrency/info` | Logos, descriptions, website links, explorer URLs, tags |
| `GET /v1/cryptocurrency/categories` | Sector list and aggregate category stats |
| `GET /v1/cryptocurrency/category` | Constituent coins for a selected category |
| `GET /v1/cryptocurrency/trending/gainers-losers` | CMC trending gainers & losers |
| `GET /v3/cryptocurrency/quotes/historical` | Historical price quotes (plan-dependent) |
| `GET /v2/cryptocurrency/ohlcv/historical` | Historical OHLCV candles for coin charts (plan-dependent) |
| `GET /v1/global-metrics/quotes/latest` | Global market cap, 24h volume, BTC & ETH dominance |

---

## Snapshot Database Schema & Methodology

Each recorded snapshot in `price_snapshots` stores:
- `id` (string)
- `cmc_coin_id` (number)
- `symbol` (string)
- `price_usd` (number)
- `market_cap` (number)
- `volume_24h` (number)
- `timestamp` (UTC ISO-8601 string)
- `data_source` (`coinmarketcap` | `coingecko` | `demo`)

Snapshots are indexed in memory by `(data_source, cmc_coin_id)` sorted by UTC epoch milliseconds. When computing custom timeframes (e.g., `15m`, `45m`, `90m`, `6h`), binary search locates the closest snapshot within a documented tolerance window (25% of interval, bounded between 2m and 12h). If no valid snapshot exists within tolerance, CoinPulse displays `Collecting data` or `Insufficient history`.

---

## API Plan Limitations & Demonstration Mode

- Historical OHLCV and historical quotes endpoints on CoinMarketCap require upgraded CMC Pro plans; when unavailable on Basic plans, CoinPulse falls back gracefully to its own accumulated UTC price snapshots.
- When `CMC_API_KEY` is not set in the environment, CoinPulse automatically activates a clearly labeled **Demonstration Mode** with 100+ seeded assets and live snapshot collection so all scanners, filters, and charts remain testable.

---

## Disclaimer

CoinPulse provides cryptocurrency market data and analytical indicators for informational and research purposes only. Market movements and momentum scores do not guarantee future performance. CoinPulse does not provide financial advice or execute trades. Always conduct your own research before making trading decisions.
