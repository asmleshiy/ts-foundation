import { RedisCacheStore } from './redis-cache-store'
import { RedisLockStore } from './redis-lock-store'
import { RedisQueueStore } from './redis-queue-store'
import { RedisRateStore } from './redis-rate-store'
import { RedisStoreArgs } from './types'

export type RedisStores = {
  cache: RedisCacheStore
  lock: RedisLockStore
  queue: RedisQueueStore
  rate: RedisRateStore
}

/**
 * @description Every Redis store on one client and prefix, for `TsFoundation.setup`.
 *
 * @example
 *
 * ```ts
 * TsFoundation.setup({
 *   stores: redisStores({
 *     client: new Redis(process.env.REDIS_URL),
 *     prefix: 'billing:',
 *   }),
 * })
 * ```
 */
export const redisStores = (args: RedisStoreArgs): RedisStores => ({
  cache: new RedisCacheStore(args),
  lock: new RedisLockStore(args),
  queue: new RedisQueueStore(args),
  rate: new RedisRateStore(args),
})
