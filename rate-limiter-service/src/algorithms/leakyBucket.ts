import { getRedisClient } from '../config/redis.js';
import { RateLimitResult } from './tokenBucket.js';

export interface LeakyBucketConfig {
  capacity: number;
  leakRate: number; // Requests per second
}

export class LeakyBucketLimiter {
  constructor(private config: LeakyBucketConfig) {}

  async checkLimit(identifier: string): Promise<RateLimitResult> {
    const redis = getRedisClient();
    const key = `rate_limit:leaky_bucket:${identifier}`;
    const now = Math.floor(Date.now() / 1000);

    const [allowed, remaining, resetAt] = await redis.leakyBucket(
      key,
      this.config.capacity,
      this.config.leakRate,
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

export default LeakyBucketLimiter;
