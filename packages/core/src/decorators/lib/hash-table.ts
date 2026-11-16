import { Checkbox } from '../../types'

import {
  Entry,
  isFresh,
  store,
  ttlOf,
} from './cache'
import { decorate, ownerOf } from './decorate'
import { keyOf } from './key'
import { AnyMethod, HashTableArgs, TypedMethodDecorator } from './method.types'

/**
 * @description Caches the method's results by its arguments, per instance (per class for a static method).
 * Arguments match by value: primitives with their type, plain objects (in any key order) and arrays at any
 * depth, a `Date` by its time; anything else, such as a class instance, matches only itself. A promise is
 * shared by concurrent calls with the same arguments, kept once resolved and dropped if it rejects; a sync
 * throw is not cached. With `ttl_ms`, a result expires `ttl_ms` after it was cached, and each cache miss
 * drops the expired results. A circular argument throws `TypeFailure`.
 *
 * @example
 *
 * ```ts
 * class Accounts {
 *
 *   @Method.HashTable({ ttl_ms: 60_000 })
 *   async find (id: string): Promise<Account> { … }
 *
 * }
 * ```
 */
export function HashTable (args?: Checkbox<HashTableArgs>): TypedMethodDecorator<AnyMethod> {
  const { ttl_ms } = args || {}
  const ttl = ttlOf(ttl_ms)

  const sweep = (cache: Map<string, Entry>): void => {
    if (ttl === Infinity) return

    cache.forEach((entry, key) => {
      if (!isFresh(entry, ttl)) cache.delete(key)
    })
  }

  return decorate(method => {
    const caches = new WeakMap<object, Map<string, Entry>>()
    const detached = {}

    const cacheOf = (owner: object): Map<string, Entry> => {
      const known = caches.get(owner)

      if (known) return known

      const created = new Map<string, Entry>()

      caches.set(owner, created)

      return created
    }

    return function (this: unknown, ...params: unknown[]): unknown {
      const key = keyOf(params)
      const cache = cacheOf(ownerOf(this, detached))
      const cached = cache.get(key)

      if (cached && isFresh(cached, ttl)) return cached.value

      sweep(cache)

      const value = method.apply(this, params)

      store(cache, key, value)

      return value
    }
  })
}
