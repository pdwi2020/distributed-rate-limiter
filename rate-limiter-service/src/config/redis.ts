import Redis from 'ioredis';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let redisClient: Redis;

// Load Lua scripts
const luaScripts = {
  tokenBucket: fs.readFileSync(path.join(__dirname, '../scripts/lua/token_bucket.lua'), 'utf8'),
  slidingWindow: fs.readFileSync(path.join(__dirname, '../scripts/lua/sliding_window.lua'), 'utf8'),
  leakyBucket: fs.readFileSync(path.join(__dirname, '../scripts/lua/leaky_bucket.lua'), 'utf8'),
  fixedWindow: fs.readFileSync(path.join(__dirname, '../scripts/lua/fixed_window.lua'), 'utf8'),
};

export async function connectRedis(): Promise<Redis> {
  if (redisClient) return redisClient;

  // Check if using Sentinel
  if (process.env.REDIS_SENTINELS) {
    const sentinels = process.env.REDIS_SENTINELS.split(',').map(s => {
      const [host, port] = s.split(':');
      return { host, port: parseInt(port) };
    });

    redisClient = new Redis({
      sentinels,
      name: process.env.REDIS_MASTER_NAME || 'mymaster',
      password: process.env.REDIS_PASSWORD,
      retryStrategy(times) {
        return Math.min(times * 50, 2000);
      },
    });
  } else {
    // Single instance
    redisClient = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
      retryStrategy(times) {
        return Math.min(times * 50, 2000);
      },
      maxRetriesPerRequest: 3,
    });
  }

  // Define Lua scripts
  redisClient.defineCommand('tokenBucket', {
    numberOfKeys: 1,
    lua: luaScripts.tokenBucket,
  });

  redisClient.defineCommand('slidingWindow', {
    numberOfKeys: 1,
    lua: luaScripts.slidingWindow,
  });

  redisClient.defineCommand('leakyBucket', {
    numberOfKeys: 1,
    lua: luaScripts.leakyBucket,
  });

  redisClient.defineCommand('fixedWindow', {
    numberOfKeys: 1,
    lua: luaScripts.fixedWindow,
  });

  redisClient.on('connect', () => console.log('✅ Redis connected'));
  redisClient.on('error', (err) => console.error('❌ Redis error:', err));
  redisClient.on('ready', () => console.log('✅ Redis ready'));

  return redisClient;
}

export function getRedisClient(): Redis {
  if (!redisClient) throw new Error('Redis not initialized. Call connectRedis() first.');
  return redisClient;
}

// Extend Redis type for custom commands
declare module 'ioredis' {
  interface RedisCommander<Context> {
    tokenBucket(
      key: string,
      capacity: number,
      refillRate: number,
      tokensRequested: number,
      timestamp: number
    ): Promise<[number, number, number]>;

    slidingWindow(
      key: string,
      limit: number,
      windowMs: number,
      timestamp: number
    ): Promise<[number, number, number]>;

    leakyBucket(
      key: string,
      capacity: number,
      leakRate: number,
      timestamp: number
    ): Promise<[number, number, number]>;

    fixedWindow(
      key: string,
      limit: number,
      windowSeconds: number,
      timestamp: number
    ): Promise<[number, number, number]>;
  }
}

export default { connectRedis, getRedisClient };
