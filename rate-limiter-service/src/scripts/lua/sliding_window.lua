-- Sliding Window Counter Algorithm
-- KEYS[1] = rate limit key
-- ARGV[1] = limit (max requests)
-- ARGV[2] = window_ms (time window in milliseconds)
-- ARGV[3] = current_timestamp_ms

local key = KEYS[1]
local limit = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local now = tonumber(ARGV[3])

local window_start = now - window_ms

-- Remove old entries outside the window
redis.call('ZREMRANGEBYSCORE', key, 0, window_start)

-- Count current requests in window
local current_count = redis.call('ZCARD', key)

local allowed = 0
local remaining = limit - current_count

if current_count < limit then
    -- Add current request with unique score
    redis.call('ZADD', key, now, now .. '-' .. redis.call('INCR', key .. ':counter'))
    allowed = 1
    remaining = remaining - 1
end

-- Set expiry
redis.call('EXPIRE', key, math.ceil(window_ms / 1000) + 1)
redis.call('EXPIRE', key .. ':counter', math.ceil(window_ms / 1000) + 1)

-- Calculate reset time
local reset_time = now + window_ms

return {allowed, remaining, math.floor(reset_time)}
