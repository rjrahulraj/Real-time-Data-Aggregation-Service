import { createApp } from './app';
import { config } from './config';
import { startPoller } from './scheduler/poller';
import { aggregateTokens } from './services/aggregator.service';

async function main(): Promise<void> {
  console.log('='.repeat(50));
  console.log('🚀 Meme Coin Aggregator Service Starting...');
  console.log('='.repeat(50));

  // Create Express app and HTTP server
  const { httpServer } = createApp();

  // Initial data fetch
  console.log('[Startup] Fetching initial token data...');
  try {
    const tokens = await aggregateTokens();
    console.log(`[Startup] Loaded ${tokens.length} tokens into cache`);
  } catch (error) {
    console.error(`[Startup] Failed to fetch initial data: ${(error as Error).message}`);
    console.log('[Startup] Continuing with empty cache, will retry on next poll');
  }

  // Start polling scheduler
  startPoller();

  // Start HTTP server
  httpServer.listen(config.port, () => {
    console.log('='.repeat(50));
    console.log(`✅ Server running on http://localhost:${config.port}`);
    console.log(`📡 WebSocket available on ws://localhost:${config.port}`);
    console.log(`⏱️  Polling interval: ${config.pollIntervalMs}ms`);
    console.log(`💾 Cache TTL: ${config.cacheTtl}s`);
    console.log(`📊 Update threshold: ${config.wsRateThresholdPercent}%`);
    console.log('='.repeat(50));
  });

  // Graceful shutdown
  const shutdown = (signal: string) => {
    console.log(`\n[Shutdown] Received ${signal}, shutting down gracefully...`);
    httpServer.close(() => {
      console.log('[Shutdown] HTTP server closed');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error) => {
  console.error('[Fatal] Failed to start server:', error);
  process.exit(1);
});
