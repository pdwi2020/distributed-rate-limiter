-- Fixed Window Counter Algorithm
-- KEYS[1] = rate limit key
-- ARGV[1] = limit
-- ARGV[2] = window_seconds
-- ARGV[3] = current_timestamp

local key = KEYS[1]
local limit = tonumber(ARGV[1])
local window_seconds = tonumber(ARGV[2])
local now = tonumber(ARGV[3])

-- Get current count
local count = redis.call('GET', key)
count = tonumber(count) or 0

local allowed = 0
local remaining = limit - count

if count < limit then
    -- Increment counter
    local new_count = redis.call('INCR', key)

    -- Set expiry on first request in window
    if new_count == 1 then
        redis.call('EXPIRE', key, window_seconds)
    end

    allowed = 1
    remaining = limit - new_count
end

-- Get TTL for reset time
local ttl = redis.call('TTL', key)
local reset_time = now + (ttl > 0 and ttl or window_seconds)

return {allowed, remaining, reset_time}
