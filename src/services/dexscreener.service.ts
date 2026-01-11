import { config } from '../config';
import { DexScreenerPair, Token } from '../types';
import { fetchWithRetry, apiLimiter } from '../utils/retry';

// SOL price in USD (approximate, would normally fetch this dynamically)
const SOL_PRICE_USD = 100;

/**
 * Convert USD value to SOL
 */
function usdToSol(usd: number | undefined): number {
  if (!usd) return 0;
  return usd / SOL_PRICE_USD;
}

/**
 * Transform DexScreener pair data to canonical Token format
 */
function transformPairToToken(pair: DexScreenerPair): Partial<Token> {
  const priceNative = parseFloat(pair.priceNative) || 0;
  const volumeH1 = pair.volume?.h1 || 0;
  const volumeH24 = pair.volume?.h24 || 0;
  const liquidityUsd = pair.liquidity?.usd || 0;
  const priceChangeH1 = pair.priceChange?.h1 || pair.priceChange?.h24 || 0;
  
  // Calculate transaction count from buys + sells
  const txnsH1 = pair.txns?.h1;
  const txnsH24 = pair.txns?.h24;
  const transactionCount = txnsH1 
    ? (txnsH1.buys + txnsH1.sells)
    : txnsH24 
      ? (txnsH24.buys + txnsH24.sells)
      : 0;

  return {
    token_address: pair.baseToken.address,
    token_name: pair.baseToken.name,
    token_ticker: pair.baseToken.symbol,
    price_sol: priceNative,
    market_cap_sol: usdToSol(pair.marketCap || pair.fdv),
    volume_sol: usdToSol(volumeH1 || volumeH24),
    liquidity_sol: usdToSol(liquidityUsd),
    transaction_count: transactionCount,
    price_1hr_change: priceChangeH1,
    protocol: pair.dexId || 'Unknown DEX',
  };
}

/**
 * Search tokens on DexScreener
 */
export async function searchDexScreener(query: string): Promise<Partial<Token>[]> {
  return apiLimiter.run(async () => {
    try {
      const url = `${config.dexScreenerBase}/dex/search?q=${encodeURIComponent(query)}`;
      
      const response = await fetchWithRetry<{ pairs?: DexScreenerPair[] }>(
        { method: 'GET', url, timeout: 10000 },
        `DexScreener search: ${query}`
      );

      if (!response.pairs || !Array.isArray(response.pairs)) {
        console.log(`[DexScreener] No pairs found for query: ${query}`);
        return [];
      }

      // Filter for Solana tokens only
      const solanaPairs = response.pairs.filter((pair) => pair.chainId === 'solana');
      
      console.log(`[DexScreener] Found ${solanaPairs.length} Solana pairs for query: ${query}`);
      
      return solanaPairs.map(transformPairToToken);
    } catch (error) {
      console.error(`[DexScreener] Error searching: ${(error as Error).message}`);
      return [];
    }
  });
}

/**
 * Get token data by address from DexScreener
 */
export async function getTokenByAddress(tokenAddress: string): Promise<Partial<Token>[]> {
  return apiLimiter.run(async () => {
    try {
      const url = `${config.dexScreenerBase}/dex/tokens/${tokenAddress}`;
      
      const response = await fetchWithRetry<{ pairs?: DexScreenerPair[] }>(
        { method: 'GET', url, timeout: 10000 },
        `DexScreener token: ${tokenAddress}`
      );

      if (!response.pairs || !Array.isArray(response.pairs)) {
        console.log(`[DexScreener] No pairs found for address: ${tokenAddress}`);
        return [];
      }

      // Filter for Solana tokens only
      const solanaPairs = response.pairs.filter((pair) => pair.chainId === 'solana');
      
      console.log(`[DexScreener] Found ${solanaPairs.length} Solana pairs for address: ${tokenAddress}`);
      
      return solanaPairs.map(transformPairToToken);
    } catch (error) {
      console.error(`[DexScreener] Error fetching token: ${(error as Error).message}`);
      return [];
    }
  });
}

/**
 * Get trending/popular tokens from DexScreener
 * Uses search with common meme coin terms
 */
export async function getTrendingTokens(): Promise<Partial<Token>[]> {
  const queries = ['SOL', 'meme', 'pump'];
  const allTokens: Partial<Token>[] = [];

  for (const query of queries) {
    const tokens = await searchDexScreener(query);
    allTokens.push(...tokens);
  }

  // Deduplicate by address
  const seen = new Set<string>();
  return allTokens.filter((token) => {
    if (!token.token_address || seen.has(token.token_address)) {
      return false;
    }
    seen.add(token.token_address);
    return true;
  });
}
