import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import { connectRedis } from './config/redis.js';
import { rateLimiter } from './middleware/rateLimiter.js';
import { initPrometheus, metricsMiddleware } from './services/prometheusService.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(metricsMiddleware);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Metrics endpoint for Prometheus
app.get('/metrics', async (req, res) => {
  const register = initPrometheus();
  res.setHeader('Content-Type', register.contentType);
  res.send(await register.metrics());
});

// Example protected routes with different tiers
app.get(
  '/api/free',
  rateLimiter({ tier: 'FREE', algorithm: 'sliding-window' }),
  (req, res) => {
    res.json({
      message: 'Free tier endpoint - 60 requests/minute',
      tier: 'FREE',
      timestamp: new Date().toISOString(),
    });
  }
);

app.get(
  '/api/pro',
  rateLimiter({ tier: 'PRO', algorithm: 'token-bucket' }),
  (req, res) => {
    res.json({
      message: 'Pro tier endpoint - 600 requests/minute',
      tier: 'PRO',
      timestamp: new Date().toISOString(),
    });
  }
);

app.get(
  '/api/enterprise',
  rateLimiter({ tier: 'ENTERPRISE', algorithm: 'token-bucket' }),
  (req, res) => {
    res.json({
      message: 'Enterprise tier endpoint - 6000 requests/minute',
      tier: 'ENTERPRISE',
      timestamp: new Date().toISOString(),
    });
  }
);

// Example routes demonstrating different algorithms
app.get(
  '/api/algorithms/token-bucket',
  rateLimiter({ algorithm: 'token-bucket', perMinute: 10 }),
  (req, res) => {
    res.json({
      algorithm: 'token-bucket',
      message: 'Token bucket handles burst traffic well',
    });
  }
);

app.get(
  '/api/algorithms/sliding-window',
  rateLimiter({ algorithm: 'sliding-window', perMinute: 10 }),
  (req, res) => {
    res.json({
      algorithm: 'sliding-window',
      message: 'Sliding window provides precise rate limiting',
    });
  }
);

app.get(
  '/api/algorithms/leaky-bucket',
  rateLimiter({ algorithm: 'leaky-bucket', perMinute: 10 }),
  (req, res) => {
    res.json({
      algorithm: 'leaky-bucket',
      message: 'Leaky bucket ensures constant output rate',
    });
  }
);

app.get(
  '/api/algorithms/fixed-window',
  rateLimiter({ algorithm: 'fixed-window', perMinute: 10 }),
  (req, res) => {
    res.json({
      algorithm: 'fixed-window',
      message: 'Fixed window is simple and low-overhead',
    });
  }
);

// API key based rate limiting example
app.get(
  '/api/api-key-limited',
  rateLimiter({
    identifierType: 'api-key',
    perMinute: 100,
    algorithm: 'sliding-window',
  }),
  (req, res) => {
    const apiKey = req.headers['x-api-key'];
    res.json({
      message: 'API key based rate limiting',
      apiKey: apiKey ? `${apiKey.toString().substring(0, 10)}...` : 'none',
    });
  }
);

// Custom rate limit example
app.post(
  '/api/expensive-operation',
  rateLimiter({
    algorithm: 'token-bucket',
    customLimits: {
      capacity: 5,
      refillRate: 1, // 1 token per second
    },
  }),
  (req, res) => {
    res.json({
      message: 'Expensive operation completed',
      note: 'Limited to 5 requests with 1/second refill',
    });
  }
);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    path: req.path,
  });
});

// Error handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err);
  res.status(500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
});

// Start server
async function startServer() {
  try {
    // Connect to Redis
    await connectRedis();
    console.log('✅ Redis connected and Lua scripts loaded');

    // Start Express server
    app.listen(PORT, () => {
      console.log(`🚀 Rate Limiter Service running on http://localhost:${PORT}`);
      console.log(`📊 Metrics available at http://localhost:${PORT}/metrics`);
      console.log(`❤️  Health check at http://localhost:${PORT}/health`);
      console.log('');
      console.log('Example endpoints:');
      console.log(`  • GET /api/free (60 req/min)`);
      console.log(`  • GET /api/pro (600 req/min)`);
      console.log(`  • GET /api/enterprise (6000 req/min)`);
      console.log(`  • GET /api/algorithms/token-bucket`);
      console.log(`  • GET /api/algorithms/sliding-window`);
      console.log(`  • GET /api/algorithms/leaky-bucket`);
      console.log(`  • GET /api/algorithms/fixed-window`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down gracefully...');
  process.exit(0);
});

startServer();
