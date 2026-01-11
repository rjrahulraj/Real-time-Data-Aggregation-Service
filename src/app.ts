import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { createServer, Server as HttpServer } from 'http';
import tokensRoutes from './routes/tokens.routes';
import { websocketService } from './services/websocket.service';

/**
 * Create and configure Express application
 */
export function createApp(): { app: Application; httpServer: HttpServer } {
  const app = express();
  const httpServer = createServer(app);

  // Middleware
  app.use(cors());
  app.use(express.json());

  // Request logging middleware
  app.use((req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - start;
      console.log(`[HTTP] ${req.method} ${req.url} ${res.statusCode} ${duration}ms`);
    });
    next();
  });

  // API routes
  app.use('/api', tokensRoutes);

  // Root endpoint
  app.get('/', (req: Request, res: Response) => {
    res.json({
      name: 'Meme Coin Aggregator API',
      version: '1.0.0',
      endpoints: {
        tokens: '/api/tokens',
        token: '/api/token/:address',
        health: '/api/health',
        websocket: 'ws://localhost:PORT (Socket.io)',
      },
    });
  });

  // 404 handler
  app.use((req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Error handler
  app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
    console.error(`[Error] ${err.message}`);
    res.status(500).json({ error: 'Internal server error' });
  });

  // Initialize WebSocket server
  websocketService.initialize(httpServer);

  return { app, httpServer };
}
