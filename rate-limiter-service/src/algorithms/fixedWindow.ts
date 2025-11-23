import { getRedisClient } from '../config/redis.js';
import { RateLimitResult } from './tokenBucket.js';

export interface FixedWindowConfig {
  limit: number;
  windowSeconds: number;
}

export class FixedWindowLimiter {
  constructor(private config: FixedWindowConfig) {}

  async checkLimit(identifier: string): Promise<RateLimitResult> {
    const redis = getRedisClient();
    const key = `rate_limit:fixed_window:${identifier}`;
    const now = Math.floor(Date.now() / 1000);

    const [allowed, remaining, resetAt] = await redis.fixedWindow(
      key,
      this.config.limit,
      this.config.windowSeconds,
      now
    );

    return {
      allowed: allowed === 1,
      remaining,
      resetAt,
      retryAfter: allowed === 0 ? resetAt - now : undefined,
    };
  }
}

export default FixedWindowLimiter;
