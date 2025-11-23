-- Token Bucket Algorithm
-- KEYS[1] = rate limit key
-- ARGV[1] = capacity (max tokens)
-- ARGV[2] = refill_rate (tokens per second)
-- ARGV[3] = tokens_requested
-- ARGV[4] = current_timestamp (seconds)

local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local refill_rate = tonumber(ARGV[2])
local tokens_requested = tonumber(ARGV[3])
local now = tonumber(ARGV[4])

-- Get current bucket state
local bucket = redis.call('HMGET', key, 'tokens', 'last_refill')
local tokens = tonumber(bucket[1])
local last_refill = tonumber(bucket[2])

-- Initialize if first time
if not tokens then
    tokens = capacity
    last_refill = now
end

-- Calculate tokens to add based on time elapsed
local elapsed = math.max(0, now - last_refill)
local tokens_to_add = elapsed * refill_rate
tokens = math.min(capacity, tokens + tokens_to_add)

-- Check if request can be satisfied
local allowed = 0
local remaining = tokens

if tokens >= tokens_requested then
    tokens = tokens - tokens_requested
    remaining = tokens
    allowed = 1

    -- Update bucket state
    redis.call('HMSET', key, 'tokens', tokens, 'last_refill', now)
    redis.call('EXPIRE', key, 3600)  -- Expire after 1 hour of inactivity
end

-- Return: allowed, remaining tokens, reset time
local reset_time = now + math.ceil((tokens_requested - tokens) / refill_rate)
return {allowed, math.floor(remaining), reset_time}
