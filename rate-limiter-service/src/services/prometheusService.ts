import { Request, Response, NextFunction } from 'express';
import client from 'prom-client';

// Create a Registry
const register = new client.Registry();

// Add default metrics
client.collectDefaultMetrics({ register });

// Custom metrics
const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_ms',
  help: 'Duration of HTTP requests in milliseconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.1, 0.5, 1, 2, 5, 10, 50, 100, 500, 1000],
});

const rateLimitHits = new client.Counter({
  name: 'rate_limit_hits_total',
  help: 'Total number of rate limit checks',
  labelNames: ['algorithm', 'allowed'],
});

const rateLimitLatency = new client.Histogram({
  name: 'rate_limit_latency_ms',
  help: 'Latency of rate limit checks in milliseconds',
  labelNames: ['algorithm'],
  buckets: [0.1, 0.5, 1, 2, 5, 10],
});

// Register custom metrics
register.registerMetric(httpRequestDuration);
register.registerMetric(rateLimitHits);
register.registerMetric(rateLimitLatency);

// Middleware to track HTTP metrics
export function metricsMiddleware(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    httpRequestDuration
      .labels(req.method, req.route?.path || req.path, res.statusCode.toString())
      .observe(duration);
  });

  next();
}

// Record rate limit metrics
export function recordRateLimitMetric(algorithm: string, allowed: boolean, latency: number) {
  rateLimitHits.labels(algorithm, allowed.toString()).inc();
  rateLimitLatency.labels(algorithm).observe(latency);
}

// Initialize and return registry
export function initPrometheus() {
  return register;
}

export { register };
export default { metricsMiddleware, recordRateLimitMetric, initPrometheus, register };
