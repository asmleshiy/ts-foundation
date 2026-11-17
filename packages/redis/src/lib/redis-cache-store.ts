import {
  CacheDeleteArgs,
  CacheGetArgs,
  CacheSetArgs,
  CacheStore,
} from '@ts-foundation/core/stores'

import { pxOf, RedisStore } from './store'
import { RedisStoreArgs } from './types'

/**
 * @description A `CacheStore` on Redis: one string per key, `<prefix>{<name>}:cache[:<id>]`, expiring with
 * `PX` when `ttl_ms` is given.
 */
export class RedisCacheStore extends RedisStore implements CacheStore {

  constructor (args: RedisStoreArgs) {
    super('RedisCacheStore', 'cache', args)
  }

  async get ({ key }: CacheGetArgs): Promise<string | undefined> {
    const value = await this.client.get(this.keyOf(key))

    return value ?? undefined
  }

  async set ({ key, ttl_ms, value }: CacheSetArgs): Promise<void> {
    const id = this.keyOf(key)

    if (ttl_ms === undefined) {
      await this.client.set(id, value)

      return
    }

    await this.client.set(id, value, 'PX', pxOf(ttl_ms))
  }

  async delete ({ key }: CacheDeleteArgs): Promise<void> {
    await this.client.del(this.keyOf(key))
  }

}
