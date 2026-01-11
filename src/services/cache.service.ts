import Redis from 'ioredis';
import { config } from '../config';

/**
 * In-memory cache fallback
 */
class InMemoryCache {
  private cache = new Map<string, { value: string; expiry: number }>();

  async get(key: string): Promise<string | null> {
    const entry = this.cache.get(key);
    if (!entry) return null;
    
    if (Date.now() > entry.expiry) {
      this.cache.delete(key);
      return null;
    }
    
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    const expiry = Date.now() + ttlSeconds * 1000;
    this.cache.set(key, { value, expiry });
  }

  async del(key: string): Promise<void> {
    this.cache.delete(key);
  }
}

/**
 * Cache service with Redis and in-memory fallback
 */
class CacheService {
  private redis: Redis | null = null;
  private memoryCache: InMemoryCache;
  private useMemoryFallback: boolean = false;

  constructor() {
    this.memoryCache = new InMemoryCache();
    this.initRedis();
  }

  private initRedis(): void {
    if (!config.redisUrl) {
      console.log('[Cache] No REDIS_URL configured, using in-memory cache');
      this.useMemoryFallback = true;
      return;
    }

    try {
      this.redis = new Redis(config.redisUrl, {
        maxRetriesPerRequest: 3,
        retryStrategy: (times: number) => {
          if (times > 3) {
            console.log('[Cache] Redis connection failed, falling back to in-memory cache');
            this.useMemoryFallback = true;
            return null;
          }
          return Math.min(times * 200, 2000);
        },
      });

      this.redis.on('connect', () => {
        console.log('[Cache] Connected to Redis');
        this.useMemoryFallback = false;
      });

      this.redis.on('error', (err) => {
        console.log(`[Cache] Redis error: ${err.message}, using in-memory fallback`);
        this.useMemoryFallback = true;
      });
    } catch (error) {
      console.log(`[Cache] Failed to initialize Redis: ${(error as Error).message}`);
      this.useMemoryFallback = true;
    }
  }

  /**
   * Get value from cache
   */
  async get<T>(key: string): Promise<T | null> {
    try {
      let value: string | null;

      if (this.useMemoryFallback || !this.redis) {
        value = await this.memoryCache.get(key);
        if (value) {
          console.log(`[Cache] Memory hit: ${key}`);
        } else {
          console.log(`[Cache] Memory miss: ${key}`);
        }
      } else {
        value = await this.redis.get(key);
        if (value) {
          console.log(`[Cache] Redis hit: ${key}`);
        } else {
          console.log(`[Cache] Redis miss: ${key}`);
        }
      }

      if (!value) return null;
      return JSON.parse(value) as T;
    } catch (error) {
      console.error(`[Cache] Error getting key ${key}: ${(error as Error).message}`);
      return null;
    }
  }

  /**
   * Set value in cache
   */
  async set<T>(key: string, value: T, ttl: number = config.cacheTtl): Promise<void> {
    try {
      const serialized = JSON.stringify(value);

      if (this.useMemoryFallback || !this.redis) {
        await this.memoryCache.set(key, serialized, ttl);
        console.log(`[Cache] Memory set: ${key} (TTL: ${ttl}s)`);
      } else {
        await this.redis.setex(key, ttl, serialized);
        console.log(`[Cache] Redis set: ${key} (TTL: ${ttl}s)`);
      }
    } catch (error) {
      console.error(`[Cache] Error setting key ${key}: ${(error as Error).message}`);
      // Fallback to memory on error
      await this.memoryCache.set(key, JSON.stringify(value), ttl);
    }
  }

  /**
   * Delete key from cache
   */
  async del(key: string): Promise<void> {
    try {
      if (this.useMemoryFallback || !this.redis) {
        await this.memoryCache.del(key);
      } else {
        await this.redis.del(key);
      }
    } catch (error) {
      console.error(`[Cache] Error deleting key ${key}: ${(error as Error).message}`);
    }
  }

  /**
   * Check if using memory fallback
   */
  isUsingMemoryFallback(): boolean {
    return this.useMemoryFallback;
  }
}

// Singleton instance
export const cacheService = new CacheService();
