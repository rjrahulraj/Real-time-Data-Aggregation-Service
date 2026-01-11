import axios, { AxiosError, AxiosRequestConfig, AxiosResponse } from 'axios';
import { config } from '../config';

/**
 * Calculate delay with exponential backoff and jitter
 */
function calculateBackoffDelay(attempt: number): number {
  const exponentialDelay = config.baseDelayMs * Math.pow(2, attempt);
  const cappedDelay = Math.min(exponentialDelay, config.maxDelayMs);
  // Add jitter: random value between 0 and 50% of the delay
  const jitter = Math.random() * cappedDelay * 0.5;
  return cappedDelay + jitter;
}

/**
 * Check if error is retryable (429 or 5xx)
 */
function isRetryableError(error: AxiosError): boolean {
  const status = error.response?.status;
  if (!status) return true; // Network errors are retryable
  return status === 429 || (status >= 500 && status < 600);
}

/**
 * Sleep for specified milliseconds
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Axios request with exponential backoff retry logic
 */
export async function fetchWithRetry<T>(
  requestConfig: AxiosRequestConfig,
  context: string = 'request'
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < config.maxRetries; attempt++) {
    const startTime = Date.now();
    
    try {
      console.log(`[Fetch] Starting ${context} (attempt ${attempt + 1}/${config.maxRetries})`);
      
      const response: AxiosResponse<T> = await axios(requestConfig);
      
      const latency = Date.now() - startTime;
      console.log(`[Fetch] Completed ${context} in ${latency}ms`);
      
      return response.data;
    } catch (error) {
      const latency = Date.now() - startTime;
      lastError = error as Error;

      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;
        const status = axiosError.response?.status;
        
        console.log(`[Fetch] Failed ${context} with status ${status || 'N/A'} in ${latency}ms`);

        if (!isRetryableError(axiosError)) {
          console.log(`[Fetch] Non-retryable error for ${context}, throwing immediately`);
          throw error;
        }

        if (attempt < config.maxRetries - 1) {
          const delay = calculateBackoffDelay(attempt);
          console.log(`[Retry] ${context} - attempt ${attempt + 1} failed, retrying in ${Math.round(delay)}ms`);
          await sleep(delay);
        }
      } else {
        console.log(`[Fetch] Non-axios error for ${context}: ${(error as Error).message}`);
        throw error;
      }
    }
  }

  console.log(`[Fetch] Max retries exceeded for ${context}`);
  throw lastError || new Error(`Max retries exceeded for ${context}`);
}

/**
 * Simple concurrency limiter using a semaphore pattern
 */
export class ConcurrencyLimiter {
  private running: number = 0;
  private queue: (() => void)[] = [];

  constructor(private maxConcurrent: number) {}

  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }

  private acquire(): Promise<void> {
    return new Promise((resolve) => {
      if (this.running < this.maxConcurrent) {
        this.running++;
        resolve();
      } else {
        this.queue.push(resolve);
      }
    });
  }

  private release(): void {
    this.running--;
    const next = this.queue.shift();
    if (next) {
      this.running++;
      next();
    }
  }
}

// Global concurrency limiter instance
export const apiLimiter = new ConcurrencyLimiter(config.maxConcurrentRequests);
