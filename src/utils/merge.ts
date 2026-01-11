import { Token } from '../types';

/**
 * Normalize token ticker for matching
 */
export function normalizeTicker(ticker: string): string {
  return ticker.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Normalize token name for matching
 */
export function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Generate a matching key for tokens
 * Primary: token_address
 * Fallback: normalized ticker + name
 */
export function getTokenMatchKey(token: Partial<Token>): string {
  if (token.token_address) {
    return token.token_address;
  }
  // Fallback to normalized ticker + name heuristic
  const ticker = token.token_ticker ? normalizeTicker(token.token_ticker) : '';
  const name = token.token_name ? normalizeName(token.token_name) : '';
  return `${ticker}:${name}`;
}

/**
 * Merge two tokens following the specified merge rules:
 * - liquidity_sol: sum
 * - volume_sol: sum
 * - market_cap_sol: sum when available
 * - price_sol: weighted average by liquidity (if liquidity present; otherwise simple average)
 * - transaction_count: sum
 * - protocol: unique protocol names joined with comma
 * - price_1hr_change: weighted average by liquidity if possible
 */
export function mergeTokens(existing: Token, incoming: Partial<Token>): Token {
  const existingLiquidity = existing.liquidity_sol || 0;
  const incomingLiquidity = incoming.liquidity_sol || 0;
  const totalLiquidity = existingLiquidity + incomingLiquidity;

  // Calculate weighted average for price
  let mergedPrice: number;
  if (totalLiquidity > 0) {
    mergedPrice =
      (existing.price_sol * existingLiquidity + (incoming.price_sol || 0) * incomingLiquidity) /
      totalLiquidity;
  } else {
    // Simple average if no liquidity data
    const count = incoming.price_sol ? 2 : 1;
    mergedPrice = (existing.price_sol + (incoming.price_sol || 0)) / count;
  }

  // Calculate weighted average for price change
  let mergedPriceChange: number;
  if (totalLiquidity > 0) {
    mergedPriceChange =
      (existing.price_1hr_change * existingLiquidity +
        (incoming.price_1hr_change || 0) * incomingLiquidity) /
      totalLiquidity;
  } else {
    const count = incoming.price_1hr_change !== undefined ? 2 : 1;
    mergedPriceChange = (existing.price_1hr_change + (incoming.price_1hr_change || 0)) / count;
  }

  // Merge protocols (unique, comma-separated)
  const existingProtocols = existing.protocol.split(',').map((p) => p.trim()).filter(Boolean);
  const incomingProtocol = incoming.protocol?.trim();
  if (incomingProtocol && !existingProtocols.includes(incomingProtocol)) {
    existingProtocols.push(incomingProtocol);
  }

  return {
    token_address: existing.token_address || incoming.token_address || '',
    token_name: existing.token_name || incoming.token_name || '',
    token_ticker: existing.token_ticker || incoming.token_ticker || '',
    price_sol: mergedPrice,
    market_cap_sol: (existing.market_cap_sol || 0) + (incoming.market_cap_sol || 0),
    volume_sol: (existing.volume_sol || 0) + (incoming.volume_sol || 0),
    liquidity_sol: totalLiquidity,
    transaction_count: (existing.transaction_count || 0) + (incoming.transaction_count || 0),
    price_1hr_change: mergedPriceChange,
    protocol: existingProtocols.join(', '),
  };
}

/**
 * Merge multiple token arrays into a unified list
 */
export function mergeTokenLists(tokenLists: Partial<Token>[][]): Token[] {
  const tokenMap = new Map<string, Token>();

  for (const list of tokenLists) {
    for (const token of list) {
      // Skip malformed records
      if (!isValidToken(token)) {
        console.log(`[Merge] Skipping malformed token: ${JSON.stringify(token).slice(0, 100)}`);
        continue;
      }

      const key = getTokenMatchKey(token);
      const existing = tokenMap.get(key);

      if (existing) {
        tokenMap.set(key, mergeTokens(existing, token));
      } else {
        // Initialize new token with defaults
        tokenMap.set(key, {
          token_address: token.token_address || '',
          token_name: token.token_name || '',
          token_ticker: token.token_ticker || '',
          price_sol: token.price_sol || 0,
          market_cap_sol: token.market_cap_sol || 0,
          volume_sol: token.volume_sol || 0,
          liquidity_sol: token.liquidity_sol || 0,
          transaction_count: token.transaction_count || 0,
          price_1hr_change: token.price_1hr_change || 0,
          protocol: token.protocol || '',
        });
      }
    }
  }

  return Array.from(tokenMap.values());
}

/**
 * Validate if a token object has minimum required fields
 */
export function isValidToken(token: Partial<Token>): boolean {
  // Must have at least address OR (ticker AND name) for identification
  const hasIdentifier = token.token_address || (token.token_ticker && token.token_name);
  return Boolean(hasIdentifier);
}

/**
 * Check if price or volume change exceeds threshold
 */
export function hasSignificantChange(
  oldToken: Token,
  newToken: Token,
  thresholdPercent: number
): boolean {
  // Check price change
  if (oldToken.price_sol > 0) {
    const priceChangePercent =
      Math.abs((newToken.price_sol - oldToken.price_sol) / oldToken.price_sol) * 100;
    if (priceChangePercent >= thresholdPercent) {
      return true;
    }
  }

  // Check volume change
  if (oldToken.volume_sol > 0) {
    const volumeChangePercent =
      Math.abs((newToken.volume_sol - oldToken.volume_sol) / oldToken.volume_sol) * 100;
    if (volumeChangePercent >= thresholdPercent) {
      return true;
    }
  }

  return false;
}
