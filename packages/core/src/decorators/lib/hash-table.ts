import { scopeOf } from '../../lifecycle/lib/scope'
import { Checkbox } from '../../types'

import {
  abortedCall,
  follow,
  prepareRun,
  trackRun,
  withoutSignal,
} from './abort'
import {
  answerOf,
  Entry,
  isFresh,
  store,
  ttlOf,
} from './cache'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import { keyOf } from './key'
import {
  AnyMethod,
  FnDecorator,
  HashTableArgs,
  NotShared,
  SharedCacheArgs,
  SharedCacheDecorator,
  SharedCacheFnDecorator,
  TypedMethodDecorator,
} from './method.types'
import { isShared, sharedCache } from './shared-cache'
import { recordEvent } from './telemetry'

const buildHashTable = (args?: Checkbox<HashTableArgs> | SharedCacheArgs): Wrap => {
  if (isShared('Method.HashTable', args)) {
    const shared = args

    return (method, scope) => {
      const resolve = sharedCache('Method.HashTable', shared, method, scope)

      return call => {
        let id: string

        try {
          id = keyOf(withoutSignal(call.params), 'shared')
        }
        catch (error) {
          return Promise.reject(error)
        }

        return resolve({
          call,
          id,
        })
      }
    }
  }

  const { ttl_ms } = args || {}
  const ttl = ttlOf(ttl_ms)

  const foundationScope = scopeOf('Method.HashTable', args?.scope)

  const sweep = (cache: Map<string, Entry>): void => {
    if (ttl === Infinity) return

    cache.forEach((entry, key) => {
      if (!isFresh(entry, ttl)) cache.delete(key)
    })
  }

  return (method, scope) => {
    const caches = new WeakMap<object, Map<string, Entry>>()

    const cacheOf = (owner: object): Map<string, Entry> => {
      const known = caches.get(owner)

      if (known) return known

      const created = new Map<string, Entry>()

      caches.set(owner, created)

      return created
    }

    return call => {
      const { signal } = call.context
      const aborted = abortedCall(signal)

      if (aborted) return aborted

      const key = keyOf(withoutSignal(call.params))
      const cache = cacheOf(scope.ownerOf(call.self))
      const cached = cache.get(key)

      const answer = cached && isFresh(cached, ttl) ? answerOf(cached) : 'miss'

      recordEvent(foundationScope, {
        decorator: 'Method.HashTable',
        function: scope.functionOf(call.self),
        name: 'cache',
        result: answer,
        scope: foundationScope.name,
      })

      if (cached && answer !== 'miss') return follow(cached.value, signal)

      sweep(cache)

      const prepared = prepareRun(call.context)
      const value = method({
        ...call,
        context: prepared.context,
      })

      trackRun(value, prepared.run)
      store(cache, key, value)

      return follow(value, signal)
    }
  }
}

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
 * or a skipped write, and no store registered rejects with `TypeFailure`.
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
export function HashTable (args?: Checkbox<HashTableArgs> & NotShared): TypedMethodDecorator<AnyMethod>
export function HashTable<T = any> (args: SharedCacheArgs<T>): SharedCacheDecorator<T>
export function HashTable (args?: Checkbox<HashTableArgs> | SharedCacheArgs): TypedMethodDecorator<AnyMethod> {
  return decorate(buildHashTable(args))
}

/**
 * @description The function form of `Method.HashTable`: `Fn.HashTable(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function HashTableFn (args?: Checkbox<HashTableArgs> & NotShared): FnDecorator<AnyMethod>
export function HashTableFn<T = any> (args: SharedCacheArgs<T>): SharedCacheFnDecorator<T>
export function HashTableFn (args?: Checkbox<HashTableArgs> | SharedCacheArgs): FnDecorator<AnyMethod> {
  return decorateFn(buildHashTable(args))
}
