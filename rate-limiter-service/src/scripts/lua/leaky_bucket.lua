-- Leaky Bucket Algorithm
-- KEYS[1] = rate limit key
-- ARGV[1] = capacity (bucket size)
-- ARGV[2] = leak_rate (requests per second)
-- ARGV[3] = current_timestamp

local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local leak_rate = tonumber(ARGV[2])
local now = tonumber(ARGV[3])

-- Get current level and last leak time
local bucket = redis.call('HMGET', key, 'level', 'last_leak')
local level = tonumber(bucket[1]) or 0
local last_leak = tonumber(bucket[2]) or now

-- Calculate leak
local elapsed = math.max(0, now - last_leak)
local leaked = elapsed * leak_rate
level = math.max(0, level - leaked)

-- Try to add request
local allowed = 0
local remaining = capacity - level

if level < capacity then
    level = level + 1
    allowed = 1
    remaining = remaining - 1

    -- Update bucket
    redis.call('HMSET', key, 'level', level, 'last_leak', now)
    redis.call('EXPIRE', key, 3600)
end

-- Calculate when bucket will be empty
local reset_time = now + math.ceil(level / leak_rate)

return {allowed, math.floor(remaining), reset_time}
