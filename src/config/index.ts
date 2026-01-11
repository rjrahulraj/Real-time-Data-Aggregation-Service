import dotenv from 'dotenv';

dotenv.config();

export const config = {
  // Server
  port: parseInt(process.env.PORT || '3000', 10),

  // Redis
  redisUrl: process.env.REDIS_URL || '',

  // Cache
  cacheTtl: parseInt(process.env.CACHE_TTL || '30', 10),

  // Polling
  pollIntervalMs: parseInt(process.env.POLL_INTERVAL_MS || '5000', 10),

  // API Base URLs
  dexScreenerBase: process.env.DEX_SCREENER_BASE || 'https://api.dexscreener.com/latest',
  jupiterApiBase: process.env.JUPITER_API_BASE || 'https://lite-api.jup.ag/tokens/v2',
  coingeckoApiBase: process.env.COINGECKO_API_BASE || 'https://api.coingecko.com/api/v3',

  // WebSocket
  wsRateThresholdPercent: parseFloat(process.env.WS_RATE_THRESHOLD_PERCENT || '0.5'),

  // Retry config
  maxRetries: 5,
  baseDelayMs: 1000,
  maxDelayMs: 30000,

  // Concurrency limiter
  maxConcurrentRequests: 3,
};

export const CACHE_KEYS = {
  tokensList: 'tokens:list',
  tokenByAddress: (address: string) => `tokens:byAddress:${address}`,
};
