import { Request, Response, NextFunction } from 'express';
import { TokenBucketLimiter } from '../algorithms/tokenBucket.js';
import { SlidingWindowLimiter } from '../algorithms/slidingWindow.js';
import { LeakyBucketLimiter } from '../algorithms/leakyBucket.js';
import { FixedWindowLimiter } from '../algorithms/fixedWindow.js';

export interface RateLimitConfig {
  algorithm?: 'token-bucket' | 'sliding-window' | 'leaky-bucket' | 'fixed-window';
  tier?: 'FREE' | 'PRO' | 'ENTERPRISE';
  perMinute?: number;
  perHour?: number;
  perDay?: number;
  identifierType?: 'ip' | 'api-key' | 'user-id';
  customLimits?: {
    capacity?: number;
    refillRate?: number;
    leakRate?: number;
  };
  onLimitReached?: (req: Request, res: Response) => void;
}

const TIER_LIMITS = {
  FREE: { perMinute: 60, perHour: 1000, perDay: 10000 },
  PRO: { perMinute: 600, perHour: 20000, perDay: 500000 },
  ENTERPRISE: { perMinute: 6000, perHour: 200000, perDay: 5000000 },
};

export function rateLimiter(config: RateLimitConfig = {}) {
  const algorithm = config.algorithm || 'sliding-window';
  const tier = config.tier || 'FREE';
  const limits = { ...TIER_LIMITS[tier], ...config };

  return async (req: Request, res: Response, next: NextFunction) => {
    const startTime = Date.now();

    try {
      // Get identifier
      const identifier = getIdentifier(req, config.identifierType);

      // Create limiter based on algorithm
      let limiter;
      switch (algorithm) {
        case 'token-bucket':
          limiter = new TokenBucketLimiter({
            capacity: config.customLimits?.capacity || limits.perMinute,
            refillRate: config.customLimits?.refillRate || limits.perMinute / 60,
          });
          break;
        case 'sliding-window':
          limiter = new SlidingWindowLimiter({
            limit: limits.perMinute,
            windowMs: 60000,
          });
          break;
        case 'leaky-bucket':
          limiter = new LeakyBucketLimiter({
            capacity: config.customLimits?.capacity || limits.perMinute,
            leakRate: config.customLimits?.leakRate || limits.perMinute / 60,
          });
          break;
        case 'fixed-window':
          limiter = new FixedWindowLimiter({
            limit: limits.perMinute,
            windowSeconds: 60,
          });
          break;
        default:
          limiter = new SlidingWindowLimiter({
            limit: limits.perMinute,
            windowMs: 60000,
          });
      }

      // Check rate limit
      const result = await limiter.checkLimit(identifier);

      // Set rate limit headers
      res.setHeader('X-RateLimit-Limit', limits.perMinute);
      res.setHeader('X-RateLimit-Remaining', result.remaining);
      res.setHeader('X-RateLimit-Reset', result.resetAt);
      res.setHeader('X-RateLimit-Algorithm', algorithm);

      // Calculate and log latency
      const latency = Date.now() - startTime;
      console.log(`Rate limit check: ${latency}ms | ${identifier} | ${algorithm} | allowed: ${result.allowed}`);

      if (!result.allowed) {
        if (result.retryAfter) {
          res.setHeader('Retry-After', result.retryAfter);
        }

        if (config.onLimitReached) {
          config.onLimitReached(req, res);
        } else {
          return res.status(429).json({
            error: 'Too Many Requests',
            message: `Rate limit exceeded. You have made too many requests.`,
            limit: limits.perMinute,
            remaining: result.remaining,
            resetAt: result.resetAt,
            retryAfter: result.retryAfter,
          });
        }
        return;
      }

      next();
    } catch (error) {
      console.error('Rate limiter error:', error);
      // Fail open - allow request on error
      next();
    }
  };
}

function getIdentifier(req: Request, type?: string): string {
  if (type === 'api-key') {
    return (req.headers['x-api-key'] as string) || req.ip || 'unknown';
  }
  if (type === 'user-id') {
    return (req as any).user?.id || req.ip || 'unknown';
  }
  // Default to IP
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export default rateLimiter;
