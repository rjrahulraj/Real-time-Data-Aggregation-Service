import { Token } from '../types';
import { getTrendingTokens, getTokenByAddress as getDexScreenerToken } from './dexscreener.service';
import { getPopularTokens, getJupiterTokenByAddress } from './jupiter.service';
import { mergeTokenLists } from '../utils/merge';
import { cacheService } from './cache.service';
import { CACHE_KEYS } from '../config';

/**
 * Aggregate tokens from multiple DEX sources
 */
export async function aggregateTokens(): Promise<Token[]> {
  console.log('[Aggregator] Starting token aggregation from multiple sources');
  const startTime = Date.now();

  // Fetch from both sources in parallel
  const [dexScreenerTokens, jupiterTokens] = await Promise.all([
    getTrendingTokens(),
    getPopularTokens(),
  ]);

  console.log(`[Aggregator] Fetched ${dexScreenerTokens.length} tokens from DexScreener`);
  console.log(`[Aggregator] Fetched ${jupiterTokens.length} tokens from Jupiter`);

  // Merge token lists
  const mergedTokens = mergeTokenLists([dexScreenerTokens, jupiterTokens]);
  
  const latency = Date.now() - startTime;
  console.log(`[Aggregator] Merged into ${mergedTokens.length} unique tokens in ${latency}ms`);

  // Cache the results
  await cacheService.set(CACHE_KEYS.tokensList, mergedTokens);
  
  // Cache individual tokens by address
  for (const token of mergedTokens) {
    if (token.token_address) {
      await cacheService.set(CACHE_KEYS.tokenByAddress(token.token_address), token);
    }
  }

  return mergedTokens;
}

/**
 * Get aggregated data for a specific token address
 */
export async function aggregateTokenByAddress(address: string): Promise<Token | null> {
  console.log(`[Aggregator] Aggregating data for token: ${address}`);
  
  // Check cache first
  const cached = await cacheService.get<Token>(CACHE_KEYS.tokenByAddress(address));
  if (cached) {
    console.log(`[Aggregator] Cache hit for token: ${address}`);
    return cached;
  }
  
  console.log(`[Aggregator] Cache miss for token: ${address}`);

  // Fetch from both sources
  const [dexScreenerTokens, jupiterToken] = await Promise.all([
    getDexScreenerToken(address),
    getJupiterTokenByAddress(address),
  ]);

  const tokenLists: Partial<Token>[][] = [dexScreenerTokens];
  if (jupiterToken) {
    tokenLists.push([jupiterToken]);
  }

  const mergedTokens = mergeTokenLists(tokenLists);
  
  if (mergedTokens.length === 0) {
    return null;
  }

  const token = mergedTokens[0];
  
  // Cache the result
  await cacheService.set(CACHE_KEYS.tokenByAddress(address), token);

  return token;
}

/**
 * Get cached token list or fetch fresh data
 */
export async function getCachedTokens(): Promise<Token[]> {
  const cached = await cacheService.get<Token[]>(CACHE_KEYS.tokensList);
  
  if (cached) {
    console.log(`[Aggregator] Using cached token list (${cached.length} tokens)`);
    return cached;
  }
  
  console.log('[Aggregator] No cached tokens, fetching fresh data');
  return aggregateTokens();
}

/**
 * Get previous token snapshot for comparison
 */
export async function getPreviousSnapshot(): Promise<Map<string, Token>> {
  const tokens = await cacheService.get<Token[]>(CACHE_KEYS.tokensList);
  const map = new Map<string, Token>();
  
  if (tokens) {
    for (const token of tokens) {
      if (token.token_address) {
        map.set(token.token_address, token);
      }
    }
  }
  
  return map;
}
