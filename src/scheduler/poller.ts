import { config } from '../config';
import { Token, TokenUpdate } from '../types';
import { aggregateTokens, getPreviousSnapshot } from '../services/aggregator.service';
import { websocketService } from '../services/websocket.service';
import { hasSignificantChange } from '../utils/merge';

let pollerInterval: NodeJS.Timeout | null = null;
let isPolling = false;

/**
 * Poll upstream APIs and emit updates for changed tokens
 */
async function pollAndEmitUpdates(): Promise<void> {
  if (isPolling) {
    console.log('[Poller] Previous poll still running, skipping');
    return;
  }

  isPolling = true;
  const startTime = Date.now();
  console.log('[Poller] Starting poll cycle');

  try {
    // Get previous snapshot before fetching new data
    const previousSnapshot = await getPreviousSnapshot();
    
    // Fetch fresh data from upstream APIs
    const freshTokens = await aggregateTokens();
    
    // Find tokens with significant changes
    const updates: TokenUpdate[] = [];
    
    for (const newToken of freshTokens) {
      const oldToken = previousSnapshot.get(newToken.token_address);
      
      if (oldToken) {
        // Check if change exceeds threshold
        if (hasSignificantChange(oldToken, newToken, config.wsRateThresholdPercent)) {
          updates.push({
            token_address: newToken.token_address,
            price_sol: newToken.price_sol,
            price_1hr_change: newToken.price_1hr_change,
            volume_sol: newToken.volume_sol,
            liquidity_sol: newToken.liquidity_sol,
            timestamp: Date.now(),
          });
        }
      } else {
        // New token - emit update
        updates.push({
          token_address: newToken.token_address,
          price_sol: newToken.price_sol,
          price_1hr_change: newToken.price_1hr_change,
          volume_sol: newToken.volume_sol,
          liquidity_sol: newToken.liquidity_sol,
          timestamp: Date.now(),
        });
      }
    }

    // Emit updates via WebSocket
    if (updates.length > 0) {
      websocketService.emitTokenUpdates(updates);
      console.log(`[Poller] Emitted ${updates.length} token updates`);
    } else {
      console.log('[Poller] No significant changes detected');
    }

    const latency = Date.now() - startTime;
    console.log(`[Poller] Poll cycle completed in ${latency}ms`);
  } catch (error) {
    console.error(`[Poller] Error during poll cycle: ${(error as Error).message}`);
  } finally {
    isPolling = false;
  }
}

/**
 * Start the polling scheduler
 */
export function startPoller(): void {
  if (pollerInterval) {
    console.log('[Poller] Already running');
    return;
  }

  console.log(`[Poller] Starting with interval ${config.pollIntervalMs}ms`);
  
  // Initial poll
  pollAndEmitUpdates();
  
  // Schedule recurring polls
  pollerInterval = setInterval(pollAndEmitUpdates, config.pollIntervalMs);
}

/**
 * Stop the polling scheduler
 */
export function stopPoller(): void {
  if (pollerInterval) {
    clearInterval(pollerInterval);
    pollerInterval = null;
    console.log('[Poller] Stopped');
  }
}

/**
 * Manually trigger a poll (for testing/debugging)
 */
export async function triggerPoll(): Promise<void> {
  await pollAndEmitUpdates();
}
