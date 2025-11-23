import { getRedisClient } from '../config/redis.js';
import { RateLimitResult } from './tokenBucket.js';

export interface SlidingWindowConfig {
  limit: number;
  windowMs: number;
}

export class SlidingWindowLimiter {
  constructor(private config: SlidingWindowConfig) {}

  async checkLimit(identifier: string): Promise<RateLimitResult> {
    const redis = getRedisClient();
    const key = `rate_limit:sliding_window:${identifier}`;
    const now = Date.now();

    const [allowed, remaining, resetAt] = await redis.slidingWindow(
      key,
      this.config.limit,
      this.config.windowMs,
      now
    );

    return {
      allowed: allowed === 1,
      remaining,
      resetAt,
      retryAfter: allowed === 0 ? Math.ceil((resetAt - now) / 1000) : undefined,
    };
  }
}

export default SlidingWindowLimiter;
