import {
  CacheDeleteArgs,
  CacheEntry,
  CacheGetArgs,
  CacheSetArgs,
  CacheStore,
  StoreKey,
} from '@ts-foundation/core/stores'

import { runScript, scriptOf } from './script'
import { pxOf, RedisStore } from './store'
import { RedisStoreArgs } from './types'

const SET_IF_CURRENT = scriptOf(`
if (redis.call('GET', KEYS[2]) or '0') ~= ARGV[1] then
  return 0
end
if ARGV[3] == '' then
  redis.call('SET', KEYS[1], ARGV[2])
else
  redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[3])
end
return 1
`)

const FORGET = scriptOf(`
redis.call('INCR', KEYS[2])
redis.call('DEL', KEYS[1])
return 1
`)

/**
 * @description A `CacheStore` on Redis: one string per key, `<prefix>{<name>}:cache[:<id>]`, expiring with
 * `PX` when `ttl_ms` is given, and the generation of each name in `<prefix>{<name>}:generation`, an integer
 * without expiry. Both carry the hash tag `{<name>}`, so the scripts on the two stay in one cluster slot. An
 * eviction policy that drops keys without a TTL (`allkeys-*`) can evict a generation, which then reads `'0'` again.
 */
export class RedisCacheStore extends RedisStore implements CacheStore {

  constructor (args: RedisStoreArgs) {
    super('RedisCacheStore', 'cache', args)
  }

  async get ({ key }: CacheGetArgs): Promise<CacheEntry> {
    const [value, generation] = await this.client.mget(this.keyOf(key), this.generationOf(key))
    const entry: CacheEntry = { generation: generation ?? '0' }

    if (value !== null && value !== undefined) entry.value = value

    return entry
  }

  async set ({ generation, key, ttl_ms, value }: CacheSetArgs): Promise<boolean> {
    const id = this.keyOf(key)

    if (generation !== undefined) {
      const written = await runScript({
        args: [generation, value, ttl_ms === undefined ? '' : pxOf(ttl_ms)],
        client: this.client,
        keys: [id, this.generationOf(key)],
        script: SET_IF_CURRENT,
      })

      return written === 1
    }

    if (ttl_ms === undefined) await this.client.set(id, value)
    else await this.client.set(id, value, 'PX', pxOf(ttl_ms))

    return true
  }

  async delete ({ key }: CacheDeleteArgs): Promise<void> {
    await runScript({
      args: [],
      client: this.client,
      keys: [this.keyOf(key), this.generationOf(key)],
      script: FORGET,
    })
  }

  private generationOf ({ name }: StoreKey): string {
    return this.keyOf({ name }, 'generation')
  }

}
