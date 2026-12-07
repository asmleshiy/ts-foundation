import { randomUUID } from 'node:crypto'

import { RateStore, RateTakeArgs, RateTakeResult } from '@ts-foundation/core/stores'

import { runScript, scriptOf } from './script'
import { RedisStore } from './store'
import { RedisStoreArgs } from './types'

const TAKE = scriptOf(`
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local limit = tonumber(ARGV[1])
local per_ms = tonumber(ARGV[2])

redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - per_ms)

if redis.call('ZCARD', KEYS[1]) < limit then
  redis.call('ZADD', KEYS[1], now, ARGV[3])
  redis.call('PEXPIRE', KEYS[1], math.max(1, math.ceil(per_ms)))
  return { 1, 0 }
end

local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')

if oldest[2] == nil then
  return { 0, math.ceil(per_ms) }
end

return { 0, math.ceil(tonumber(oldest[2]) + per_ms - now) }
`)

/**
 * @description A `RateStore` on Redis: the start times of the window in a sorted set,
 * `<prefix>{<name>}:rate[:<id>]`, read and written by one script on the server's clock, so every process
 * counts against one clock. The set expires `per_ms` after the latest start.
 */
export class RedisRateStore extends RedisStore implements RateStore {

  constructor (args: RedisStoreArgs) {
    super('RedisRateStore', 'rate', args)
  }

  async take ({ key, limit, per_ms }: RateTakeArgs): Promise<RateTakeResult> {
    const [allowed, retry_in_ms] = await runScript({
      args: [limit, per_ms, randomUUID()],
      client: this.client,
      keys: [this.keyOf(key)],
      script: TAKE,
    }) as [number, number]

    return {
      allowed: allowed === 1,
      retry_in_ms,
    }
  }

}
