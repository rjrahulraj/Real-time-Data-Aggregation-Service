/**
 * Token canonical schema - matches the required sample structure exactly
 */
export interface Token {
  token_address: string;
  token_name: string;
  token_ticker: string;
  price_sol: number;
  market_cap_sol: number;
  volume_sol: number;
  liquidity_sol: number;
  transaction_count: number;
  price_1hr_change: number;
  protocol: string;
}

/**
 * Token update payload for WebSocket events
 */
export interface TokenUpdate {
  token_address: string;
  price_sol: number;
  price_1hr_change: number;
  volume_sol: number;
  liquidity_sol: number;
  timestamp: number;
}

/**
 * Raw token data from DexScreener API
 */
export interface DexScreenerPair {
  chainId: string;
  dexId: string;
  pairAddress: string;
  baseToken: {
    address: string;
    name: string;
    symbol: string;
  };
  priceNative: string;
  priceUsd?: string;
  txns?: {
    h1?: { buys: number; sells: number };
    h24?: { buys: number; sells: number };
  };
  volume?: {
    h1?: number;
    h24?: number;
    h6?: number;
    m5?: number;
  };
  priceChange?: {
    h1?: number;
    h24?: number;
    h6?: number;
    m5?: number;
  };
  liquidity?: {
    usd?: number;
    base?: number;
    quote?: number;
  };
  fdv?: number;
  marketCap?: number;
}

/**
 * Raw token data from Jupiter API
 */
export interface JupiterToken {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  daily_volume?: number;
  liquidity?: number;
  price?: number;
  market_cap?: number;
}

/**
 * Pagination cursor structure
 */
export interface PaginationCursor {
  lastIndex: number;
  sort: string;
  timeframe: string;
}

/**
 * API response structure for token list
 */
export interface TokenListResponse {
  data: Token[];
  nextCursor: string | null;
}

/**
 * Timeframe options
 */
export type Timeframe = '1h' | '24h' | '7d';

/**
 * Sort options
 */
export type SortOption = 'volume' | 'price_change' | 'market_cap';
