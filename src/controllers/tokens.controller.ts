import { Request, Response } from 'express';
import { getCachedTokens, aggregateTokenByAddress } from '../services/aggregator.service';
import { Token, PaginationCursor, SortOption, Timeframe } from '../types';

/**
 * Encode cursor to base64
 */
function encodeCursor(cursor: PaginationCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64');
}

/**
 * Decode cursor from base64
 */
function decodeCursor(encoded: string): PaginationCursor | null {
  try {
    const decoded = Buffer.from(encoded, 'base64').toString('utf-8');
    return JSON.parse(decoded) as PaginationCursor;
  } catch {
    return null;
  }
}

/**
 * Sort tokens by specified field
 */
function sortTokens(tokens: Token[], sort: SortOption): Token[] {
  const sorted = [...tokens];
  
  switch (sort) {
    case 'volume':
      sorted.sort((a, b) => b.volume_sol - a.volume_sol);
      break;
    case 'price_change':
      sorted.sort((a, b) => b.price_1hr_change - a.price_1hr_change);
      break;
    case 'market_cap':
      sorted.sort((a, b) => b.market_cap_sol - a.market_cap_sol);
      break;
    default:
      sorted.sort((a, b) => b.volume_sol - a.volume_sol);
  }
  
  return sorted;
}

/**
 * Filter tokens by timeframe (best-effort with available data)
 * Note: We use price_1hr_change as the primary metric; if only 24h data is available from upstream,
 * that value is used for all timeframes.
 */
function filterByTimeframe(tokens: Token[], timeframe: Timeframe): Token[] {
  // Currently, the canonical schema has price_1hr_change
  // For 24h and 7d, we still use the same field as upstream APIs
  // typically provide 1h, 6h, 24h changes. We document this limitation.
  return tokens; // No actual filtering needed as we include all tokens
}

/**
 * GET /api/tokens
 * Returns paginated list of tokens with optional filtering and sorting
 */
export async function getTokens(req: Request, res: Response): Promise<void> {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const cursor = req.query.cursor as string | undefined;
    const sort = (req.query.sort as SortOption) || 'volume';
    const timeframe = (req.query.timeframe as Timeframe) || '1h';

    // Validate sort option
    if (!['volume', 'price_change', 'market_cap'].includes(sort)) {
      res.status(400).json({ error: 'Invalid sort option. Use: volume, price_change, or market_cap' });
      return;
    }

    // Validate timeframe
    if (!['1h', '24h', '7d'].includes(timeframe)) {
      res.status(400).json({ error: 'Invalid timeframe. Use: 1h, 24h, or 7d' });
      return;
    }

    // Get cached tokens (no additional API calls)
    let tokens = await getCachedTokens();
    
    // Apply filtering
    tokens = filterByTimeframe(tokens, timeframe);
    
    // Apply sorting
    tokens = sortTokens(tokens, sort);

    // Determine start index from cursor
    let startIndex = 0;
    if (cursor) {
      const decodedCursor = decodeCursor(cursor);
      if (decodedCursor) {
        // Validate cursor matches current sort/timeframe
        if (decodedCursor.sort === sort && decodedCursor.timeframe === timeframe) {
          startIndex = decodedCursor.lastIndex;
        }
      }
    }

    // Paginate
    const paginatedTokens = tokens.slice(startIndex, startIndex + limit);
    const hasMore = startIndex + limit < tokens.length;

    // Generate next cursor
    let nextCursor: string | null = null;
    if (hasMore) {
      nextCursor = encodeCursor({
        lastIndex: startIndex + limit,
        sort,
        timeframe,
      });
    }

    res.json({
      data: paginatedTokens,
      nextCursor,
    });
  } catch (error) {
    console.error(`[Controller] Error fetching tokens: ${(error as Error).message}`);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * GET /api/token/:address
 * Returns merged token snapshot for a specific address
 */
export async function getTokenByAddress(req: Request, res: Response): Promise<void> {
  try {
    const { address } = req.params;

    if (!address) {
      res.status(400).json({ error: 'Token address is required' });
      return;
    }

    const token = await aggregateTokenByAddress(address);

    if (!token) {
      res.status(404).json({ error: 'Token not found' });
      return;
    }

    res.json(token);
  } catch (error) {
    console.error(`[Controller] Error fetching token: ${(error as Error).message}`);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * GET /api/health
 * Health check endpoint
 */
export async function healthCheck(req: Request, res: Response): Promise<void> {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
}
