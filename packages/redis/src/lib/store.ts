import { StoreKey } from '@ts-foundation/core/stores'

import { checkPrefix, redisKey, StoreKind } from './key'
import { RedisClient, RedisStoreArgs } from './types'

/**
 * @description What every Redis adapter shares: the client and the keys of one store kind under a checked
 * prefix.
 */
export abstract class RedisStore {

  protected readonly client: RedisClient

  private readonly kind: StoreKind

  private readonly prefix: string

  protected constructor (adapter: string, kind: StoreKind, { client, prefix }: RedisStoreArgs) {
    checkPrefix(adapter, prefix)
    this.client = client
    this.kind = kind
    this.prefix = prefix
  }

  protected keyOf (key: StoreKey, kind: StoreKind = this.kind): string {
    return redisKey(this.prefix, kind, key)
  }

}

/**
 * @description A TTL Redis accepts for `PX`: a whole number of milliseconds, at least 1.
 */
export const pxOf = (ttl_ms: number): number => Math.max(1, Math.ceil(ttl_ms))
