import { scopeOf } from '../../lifecycle/lib/scope'
import { Checkbox } from '../../types'

import {
  abortedCall,
  follow,
  prepareRun,
  trackRun,
  withoutSignal,
} from './abort'
import { checkBy, groupOf } from './by'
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
  GroupedDecorator,
  GroupedFnDecorator,
  HashTableArgs,
  HashTableByArgs,
  NotShared,
  SharedCacheDecorator,
  SharedCacheFnDecorator,
  SharedHashTableArgs,
  TypedMethodDecorator,
} from './method.types'
import { isShared, sharedCache } from './shared-cache'
import { recordEvent } from './telemetry'

const DECORATOR = 'Method.HashTable'

type HashTableOptions = Checkbox<HashTableArgs> | HashTableByArgs<unknown[]> | SharedHashTableArgs

const buildHashTable = (args?: HashTableOptions): Wrap => {
  const { by } = (args || {}) as Partial<HashTableByArgs<unknown[]>>

  checkBy(DECORATOR, by)

  if (isShared(DECORATOR, args)) {
    const shared = args

    return (method, scope) => {
      const resolve = sharedCache(DECORATOR, shared, method, scope)

      return call => {
        let id: string

        try {
          id = by ? groupOf(DECORATOR, by, call.params) as string : keyOf(withoutSignal(call.params), 'shared')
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

  const foundationScope = scopeOf(DECORATOR, args?.scope)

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

      const key = by ? groupOf(DECORATOR, by, call.params) as string : keyOf(withoutSignal(call.params))
      const cache = cacheOf(scope.ownerOf(call.self))
      const cached = cache.get(key)

      const answer = cached && isFresh(cached, ttl) ? answerOf(cached) : 'miss'

      recordEvent(foundationScope, {
        decorator: DECORATOR,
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
 * `by` names a call's entry instead of the arguments' key: it takes the method's arguments as the caller passed
 * them and returns a string, so a caller knowing the value can name the entry; a value that is not a string throws
 * `TypeFailure`, and a `by` that throws fails the call with its error. Calls with one value share one entry,
 * whatever their other arguments.
 *
 * With `shared`, results go to a `CacheStore` instead, under `{ name: shared, id: <arguments' key> }`, or
 * `<by's value>` with `by`, for `ttl_ms`: every instance in every process reads them. Only async methods; `ttl_ms`
 * is required. Without `by`, an argument that matches by identity (a class instance, a `Map`, a function, a symbol)
 * has no meaning in another process, so the call rejects with `TypeFailure`; with `by`, only its value reaches the
 * store, so any argument is accepted. Otherwise as `Method.Instance({ shared })`: one promise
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
 *     by: (account: Account) => account.id,
 *     shared: 'accounts.profile',
 *     ttl_ms: 300_000,
 *   })
 *   async profile (account: Account): Promise<Profile> { … }
 *
 * }
 * ```
 */
export function HashTable (args?: Checkbox<HashTableArgs> & NotShared): TypedMethodDecorator<AnyMethod>
export function HashTable<P extends unknown[]> (args: HashTableByArgs<P> & NotShared): GroupedDecorator<P, AnyMethod>
export function HashTable<T = any, P extends unknown[] = unknown[]> (
  args: SharedHashTableArgs<T, P>,
): SharedCacheDecorator<T, P>
export function HashTable (args?: HashTableOptions): TypedMethodDecorator<AnyMethod> {
  return decorate(buildHashTable(args))
}

/**
 * @description The function form of `Method.HashTable`: `Fn.HashTable(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function HashTableFn (args?: Checkbox<HashTableArgs> & NotShared): FnDecorator<AnyMethod>
export function HashTableFn<P extends unknown[]> (
  args: HashTableByArgs<P> & NotShared,
): GroupedFnDecorator<P, AnyMethod>
export function HashTableFn<T = any, P extends unknown[] = unknown[]> (
  args: SharedHashTableArgs<T, P>,
): SharedCacheFnDecorator<T, P>
export function HashTableFn (args?: HashTableOptions): FnDecorator<AnyMethod> {
  return decorateFn(buildHashTable(args))
}
