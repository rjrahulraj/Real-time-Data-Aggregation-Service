# 🪙 Meme Coin Aggregator Service

A real-time data aggregation service for Solana meme coin tokens. Aggregates data from multiple DEX APIs (DexScreener & Jupiter), provides REST API with pagination, and real-time WebSocket updates.

## 📐 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          Meme Coin Aggregator Service                       │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   ┌──────────────┐    ┌──────────────┐                                      │
│   │  DexScreener │    │   Jupiter    │     Upstream DEX APIs                │
│   │     API      │    │     API      │                                      │
│   └──────┬───────┘    └──────┬───────┘                                      │
│          │                   │                                              │
│          └─────────┬─────────┘                                              │
│                    │                                                        │
│                    ▼                                                        │
│   ┌────────────────────────────────┐                                        │
│   │     🔄 Aggregator Service      │  ← Merges & normalizes tokens          │
│   │   (merge by address/ticker)   │                                         │
│   └────────────────┬───────────────┘                                        │
│                    │                                                        │
│                    ▼                                                        │
│   ┌────────────────────────────────┐                                        │
│   │      💾 Cache Service          │  ← Redis (or in-memory fallback)       │
│   │   TTL: 30s (configurable)     │                                         │
│   └────────────────┬───────────────┘                                        │
│                    │                                                        │
│        ┌───────────┴───────────┐                                            │
│        │                       │                                            │
│        ▼                       ▼                                            │
│   ┌──────────┐          ┌───────────────┐                                   │
│   │ 🌐 REST  │          │  📡 WebSocket │                                    │
│   │   API    │          │   (Socket.io) │                                   │
│   └──────────┘          └───────────────┘                                   │
│                                                                             │
│   ┌────────────────────────────────┐                                        │
│   │      ⏱️ Poller Scheduler       │  ← Polls every 5s (configurable)       │
│   │  (exponential backoff + jitter)│                                        │
│   └────────────────────────────────┘                                        │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### Prerequisites

- Node.js >= 18
- npm or yarn
- Redis (optional - falls back to in-memory cache)

### Installation

```bash
# Clone and navigate to project
cd meme-coin-aggregator

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Build TypeScript
npm run build

# Start server
npm start
```

### Development Mode

```bash
npm run dev
```

## 🔧 Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP server port |
| `REDIS_URL` | `` | Redis connection URL (empty = in-memory fallback) |
| `CACHE_TTL` | `30` | Cache TTL in seconds |
| `POLL_INTERVAL_MS` | `5000` | Polling interval in milliseconds |
| `DEX_SCREENER_BASE` | `https://api.dexscreener.com/latest` | DexScreener API base URL |
| `JUPITER_API_BASE` | `https://lite-api.jup.ag/tokens/v2` | Jupiter API base URL |
| `COINGECKO_API_BASE` | `https://api.coingecko.com/api/v3` | CoinGecko API base URL |
| `WS_RATE_THRESHOLD_PERCENT` | `0.5` | Minimum % change to emit WebSocket update |

## 📚 API Documentation

### REST Endpoints

#### `GET /api/tokens`

Returns paginated list of aggregated tokens.

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `limit` | number | 20 | Items per page (max 100) |
| `cursor` | string | - | Pagination cursor (base64) |
| `sort` | string | `volume` | Sort by: `volume`, `price_change`, `market_cap` |
| `timeframe` | string | `1h` | Filter: `1h`, `24h`, `7d` |

**Response:**

```json
{
  "data": [
    {
      "token_address": "576P1t7XsRL4ZVj38LV2eYWxXRPguBADA8BxcNz1xo8y",
      "token_name": "PIPE CTO",
      "token_ticker": "PIPE",
      "price_sol": 4.4141209798877615e-7,
      "market_cap_sol": 441.41209798877617,
      "volume_sol": 1322.4350391679925,
      "liquidity_sol": 149.359428555,
      "transaction_count": 2205,
      "price_1hr_change": 120.61,
      "protocol": "Raydium CLMM"
    }
  ],
  "nextCursor": "eyJsYXN0SW5kZXgiOjIwLCJzb3J0Ijoidm9sdW1lIiwidGltZWZyYW1lIjoiMWgifQ=="
}
```

#### `GET /api/token/:address`

Returns merged token data for a specific address.

**Response:**

```json
{
  "token_address": "So11111111111111111111111111111111111111112",
  "token_name": "Wrapped SOL",
  "token_ticker": "SOL",
  "price_sol": 1.0,
  "market_cap_sol": 1000000,
  "volume_sol": 500000,
  "liquidity_sol": 250000,
  "transaction_count": 10000,
  "price_1hr_change": 0.5,
  "protocol": "Jupiter, Raydium"
}
```

#### `GET /api/health`

Health check endpoint.

### WebSocket (Socket.io)

Connect to `ws://localhost:3000` using Socket.io client.

#### Events

**Client → Server:**

```javascript
// Subscribe to updates
socket.emit('subscribe', { timeframe: '1h' });

// Unsubscribe
socket.emit('unsubscribe', { timeframe: '1h' });
```

**Server → Client:**

```javascript
// Subscription confirmation
socket.on('subscribed', (data) => {
  // { timeframe: '1h', message: 'Subscription successful' }
});

// Individual token update (when price/volume changes > threshold)
socket.on('token_update', (data) => {
  // {
  //   token_address: '...',
  //   price_sol: 0.0001,
  //   price_1hr_change: 5.2,
  //   volume_sol: 1000,
  //   liquidity_sol: 500,
  //   timestamp: 1704067200000
  // }
});

// Batch update
socket.on('batch_update', (data) => {
  // { updates: [...], count: 10 }
});
```

#### JavaScript Client Example

```javascript
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000');

socket.on('connect', () => {
  console.log('Connected');
  socket.emit('subscribe', { timeframe: '1h' });
});

socket.on('token_update', (data) => {
  console.log('Token update:', data);
});
```

## 🔄 Data Merge Rules

When aggregating tokens from multiple sources:

| Field | Merge Strategy |
|-------|----------------|
| `liquidity_sol` | Sum |
| `volume_sol` | Sum |
| `market_cap_sol` | Sum (when available) |
| `price_sol` | Weighted average by liquidity |
| `transaction_count` | Sum |
| `protocol` | Unique names, comma-separated |
| `price_1hr_change` | Weighted average by liquidity |

## ⚡ Rate Limit Handling

- **Exponential Backoff**: Base delay 1s, max 30s
- **Jitter**: Random 0-50% of delay to prevent thundering herd
- **Retryable errors**: HTTP 429, 5xx status codes
- **Max retries**: 5 attempts
- **Concurrency limit**: 3 concurrent upstream requests

## 📁 Project Structure

```
├── src/
│   ├── app.ts                    # Express app + Socket.io init
│   ├── server.ts                 # Server entry point
│   ├── config/
│   │   └── index.ts              # Environment config
│   ├── types/
│   │   └── index.ts              # TypeScript interfaces
│   ├── services/
│   │   ├── dexscreener.service.ts
│   │   ├── jupiter.service.ts
│   │   ├── aggregator.service.ts
│   │   ├── cache.service.ts
│   │   └── websocket.service.ts
│   ├── scheduler/
│   │   └── poller.ts             # Polling scheduler
│   ├── utils/
│   │   ├── retry.ts              # Retry logic + concurrency limiter
│   │   └── merge.ts              # Token merge utilities
│   ├── routes/
│   │   └── tokens.routes.ts
│   └── controllers/
│       └── tokens.controller.ts
├── package.json
├── tsconfig.json
├── .env.example
├── .gitignore
├── README.md
├── SUMMARY.md
└── postman_collection.json
```

## ⚠️ Assumptions & Limitations

1. **Price Change Data**: The canonical schema uses `price_1hr_change`. If upstream APIs only provide 24h change data, that value is used as a best-effort approximation for all timeframe filters.

2. **SOL Price Conversion**: USD values from APIs are converted to SOL using an approximate fixed rate. For production, this should fetch real-time SOL/USD price.

3. **Token Matching**: Tokens are primarily matched by `token_address`. Fallback uses normalized `ticker + name` heuristic which may cause false matches for similarly named tokens.

4. **Timeframe Filtering**: The timeframe parameter (`1h`, `24h`, `7d`) currently uses the same underlying data from upstream APIs. More granular historical data would require additional data sources.

5. **Rate Limits**: DexScreener and Jupiter have undocumented rate limits. The service uses conservative concurrency (3 requests) and exponential backoff to handle 429 errors.

6. **Cache Invalidation**: Cache is TTL-based only. There's no manual invalidation mechanism.

7. **WebSocket Scaling**: The current implementation keeps all subscriptions in memory. For horizontal scaling, a Redis pub/sub layer would be needed.

8. **Transaction Count**: Jupiter API doesn't provide transaction counts, so merged tokens may have incomplete transaction data.

## 📝 Logging

The service logs the following events to console:

- ✅ Cache hits/misses
- 📡 Fetch start/end with latency
- 🔄 Retry attempts
- 📤 WebSocket emits
- ⚠️ Redis fallback activation
- ❌ Errors and malformed data

## 🧪 Testing the API

Use the included Postman collection (`postman_collection.json`) or curl:

```bash
# Get tokens
curl "http://localhost:3000/api/tokens"
curl "http://localhost:3000/api/tokens?limit=5&sort=volume"

# Get specific token
curl "http://localhost:3000/api/token/85ymfLLfeyYA9wV1PorpLBW1pprWfPgnm3cMEx5ppump"

# Health check
curl "http://localhost:3000/api/health"
```

