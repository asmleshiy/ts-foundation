import { Checkbox } from '../../types'

import {
  Entry,
  isFresh,
  store,
  ttlOf,
} from './cache'
import { decorate, ownerOf } from './decorate'
import { keyOf } from './key'
import {
  AnyMethod,
  AsyncMethod,
  HashTableArgs,
  SharedCacheArgs,
  TypedMethodDecorator,
} from './method.types'
import { isShared, sharedCache } from './shared-cache'

/**
 * @description Caches the method's results by its arguments, per instance (per class for a static method).
 * Arguments match by value: primitives with their type, plain objects (in any key order) and arrays at any
 * depth, a `Date` by its time; anything else, such as a class instance, matches only itself. A promise is
 * shared by concurrent calls with the same arguments, kept once resolved and dropped if it rejects; a sync
 * throw is not cached. With `ttl_ms`, a result expires `ttl_ms` after it was cached, and each cache miss
 * drops the expired results. A circular argument throws `TypeFailure`.
 *
 * With `shared`, results go to a `CacheStore` instead, under `{ name: shared, id: <arguments' key> }`, for
 * `ttl_ms`: every instance in every process reads them. Only async methods; `ttl_ms` is required. An argument
 * that matches by identity (a class instance, a `Map`, a function, a symbol) has no meaning in another
 * process, so the call rejects with `TypeFailure`. Otherwise as `Method.Instance({ shared })`: one promise
 * per arguments in a process, results as the store gives them back (JSON), a failing store counts as a miss
 * or a skipped write, and no store passed nor registered rejects with `TypeFailure`.
 *
 * @example
 *
 * ```ts
 * class Accounts {
 *
 *   @Method.HashTable({ ttl_ms: 60_000 })
 *   async find (id: string): Promise<Account> { … }
 *
 *   @Method.HashTable({
 *     shared: 'accounts.profile',
 *     ttl_ms: 300_000,
 *   })
 *   async profile (id: string): Promise<Profile> { … }
 *
 * }
 * ```
 */
export function HashTable (args?: Checkbox<HashTableArgs>): TypedMethodDecorator<AnyMethod>
export function HashTable (args: SharedCacheArgs): TypedMethodDecorator<AsyncMethod>
export function HashTable (args?: Checkbox<HashTableArgs> | SharedCacheArgs): TypedMethodDecorator<AnyMethod> {
  if (isShared('Method.HashTable', args)) {
    const shared = args

    return decorate(method => {
      const call = sharedCache('Method.HashTable', shared, method)

      return function (this: unknown, ...params: unknown[]): unknown {
        let id: string

        try {
          id = keyOf(params, 'shared')
        }
        catch (error) {
          return Promise.reject(error)
        }

        return call({
          id,
          params,
          self: this,
        })
      }
    })
  }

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
