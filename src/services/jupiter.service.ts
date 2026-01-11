import { config } from '../config';
import { JupiterToken, Token } from '../types';
import { fetchWithRetry, apiLimiter } from '../utils/retry';

/**
 * Transform Jupiter token data to canonical Token format
 */
function transformJupiterToToken(token: JupiterToken): Partial<Token> {
  return {
    token_address: token.address,
    token_name: token.name,
    token_ticker: token.symbol,
    price_sol: token.price || 0,
    market_cap_sol: token.market_cap || 0,
    volume_sol: token.daily_volume || 0,
    liquidity_sol: token.liquidity || 0,
    transaction_count: 0, // Jupiter doesn't provide transaction count
    price_1hr_change: 0, // Jupiter doesn't provide price change directly
    protocol: 'Jupiter',
  };
}

/**
 * Search tokens on Jupiter
 */
export async function searchJupiter(query: string): Promise<Partial<Token>[]> {
  return apiLimiter.run(async () => {
    try {
      const url = `${config.jupiterApiBase}/search?query=${encodeURIComponent(query)}`;
      
      const response = await fetchWithRetry<JupiterToken[]>(
        { method: 'GET', url, timeout: 10000 },
        `Jupiter search: ${query}`
      );

      if (!Array.isArray(response)) {
        console.log(`[Jupiter] Invalid response for query: ${query}`);
        return [];
      }

      console.log(`[Jupiter] Found ${response.length} tokens for query: ${query}`);
      
      return response.map(transformJupiterToToken);
    } catch (error) {
      console.error(`[Jupiter] Error searching: ${(error as Error).message}`);
      return [];
    }
  });
}

/**
 * Get popular/verified tokens from Jupiter
 */
export async function getPopularTokens(): Promise<Partial<Token>[]> {
  const queries = ['SOL', 'BONK', 'WIF'];
  const allTokens: Partial<Token>[] = [];

  for (const query of queries) {
    const tokens = await searchJupiter(query);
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

/**
 * Get token by address from Jupiter
 */
export async function getJupiterTokenByAddress(address: string): Promise<Partial<Token> | null> {
  return apiLimiter.run(async () => {
    try {
      // Jupiter search can find by address
      const url = `${config.jupiterApiBase}/search?query=${encodeURIComponent(address)}`;
      
      const response = await fetchWithRetry<JupiterToken[]>(
        { method: 'GET', url, timeout: 10000 },
        `Jupiter token: ${address}`
      );

      if (!Array.isArray(response) || response.length === 0) {
        return null;
      }

      // Find exact address match
      const token = response.find((t) => t.address === address);
      if (!token) {
        return null;
      }

      return transformJupiterToToken(token);
    } catch (error) {
      console.error(`[Jupiter] Error fetching token: ${(error as Error).message}`);
      return null;
    }
  });
}
