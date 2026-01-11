import { Server as SocketIOServer, Socket } from 'socket.io';
import { Server as HttpServer } from 'http';
import { config } from '../config';
import { Token, TokenUpdate } from '../types';

/**
 * WebSocket service for real-time token updates
 */
class WebSocketService {
  private io: SocketIOServer | null = null;
  private subscriptions = new Map<string, Set<string>>(); // timeframe -> Set<socketId>

  /**
   * Initialize Socket.io server
   */
  initialize(httpServer: HttpServer): void {
    this.io = new SocketIOServer(httpServer, {
      cors: {
        origin: '*',
        methods: ['GET', 'POST'],
      },
      pingInterval: 10000,
      pingTimeout: 5000,
    });

    this.io.on('connection', (socket: Socket) => {
      console.log(`[WebSocket] Client connected: ${socket.id}`);

      // Handle subscription requests
      socket.on('subscribe', (data: { timeframe?: string }) => {
        const timeframe = data?.timeframe || '1h';
        this.addSubscription(socket.id, timeframe);
        console.log(`[WebSocket] Client ${socket.id} subscribed to timeframe: ${timeframe}`);
        socket.emit('subscribed', { timeframe, message: 'Subscription successful' });
      });

      // Handle unsubscribe
      socket.on('unsubscribe', (data: { timeframe?: string }) => {
        const timeframe = data?.timeframe || '1h';
        this.removeSubscription(socket.id, timeframe);
        console.log(`[WebSocket] Client ${socket.id} unsubscribed from timeframe: ${timeframe}`);
      });

      // Handle disconnect
      socket.on('disconnect', (reason: string) => {
        console.log(`[WebSocket] Client disconnected: ${socket.id} (${reason})`);
        this.removeAllSubscriptions(socket.id);
      });

      // Handle errors
      socket.on('error', (error: Error) => {
        console.error(`[WebSocket] Socket error for ${socket.id}: ${error.message}`);
      });
    });

    console.log('[WebSocket] Socket.io server initialized');
  }

  /**
   * Add subscription for a socket
   */
  private addSubscription(socketId: string, timeframe: string): void {
    if (!this.subscriptions.has(timeframe)) {
      this.subscriptions.set(timeframe, new Set());
    }
    this.subscriptions.get(timeframe)!.add(socketId);
  }

  /**
   * Remove subscription for a socket
   */
  private removeSubscription(socketId: string, timeframe: string): void {
    const subs = this.subscriptions.get(timeframe);
    if (subs) {
      subs.delete(socketId);
    }
  }

  /**
   * Remove all subscriptions for a socket
   */
  private removeAllSubscriptions(socketId: string): void {
    for (const [_, subs] of this.subscriptions) {
      subs.delete(socketId);
    }
  }

  /**
   * Emit token updates to subscribed clients
   */
  emitTokenUpdates(updates: TokenUpdate[]): void {
    if (!this.io || updates.length === 0) return;

    for (const update of updates) {
      const payload = {
        ...update,
        timestamp: Date.now(),
      };

      // Emit to all connected clients
      this.io.emit('token_update', payload);
      console.log(`[WebSocket] Emitted token_update for ${update.token_address}`);
    }
  }

  /**
   * Emit batch updates
   */
  emitBatchUpdate(tokens: Token[]): void {
    if (!this.io) return;

    const updates: TokenUpdate[] = tokens.map((token) => ({
      token_address: token.token_address,
      price_sol: token.price_sol,
      price_1hr_change: token.price_1hr_change,
      volume_sol: token.volume_sol,
      liquidity_sol: token.liquidity_sol,
      timestamp: Date.now(),
    }));

    this.io.emit('batch_update', { updates, count: updates.length });
    console.log(`[WebSocket] Emitted batch_update with ${updates.length} tokens`);
  }

  /**
   * Get connected client count
   */
  getConnectedCount(): number {
    if (!this.io) return 0;
    return this.io.engine.clientsCount;
  }

  /**
   * Get Socket.io server instance
   */
  getServer(): SocketIOServer | null {
    return this.io;
  }
}

// Singleton instance
export const websocketService = new WebSocketService();
