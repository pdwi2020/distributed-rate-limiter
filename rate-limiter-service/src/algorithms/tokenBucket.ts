import { getRedisClient } from '../config/redis.js';

export interface TokenBucketConfig {
  capacity: number;      // Maximum tokens
  refillRate: number;    // Tokens per second
  tokensPerRequest?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfter?: number;
}

export class TokenBucketLimiter {
  constructor(private config: TokenBucketConfig) {}

  async checkLimit(identifier: string): Promise<RateLimitResult> {
    const redis = getRedisClient();
    const key = `rate_limit:token_bucket:${identifier}`;
    const now = Math.floor(Date.now() / 1000);

    const tokensRequested = this.config.tokensPerRequest || 1;

    const [allowed, remaining, resetAt] = await redis.tokenBucket(
      key,
      this.config.capacity,
      this.config.refillRate,
      tokensRequested,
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

export default TokenBucketLimiter;
