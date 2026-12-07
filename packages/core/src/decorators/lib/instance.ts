import { scopeOf } from '../../lifecycle/lib/scope'
import { Checkbox } from '../../types'

import {
  abortedCall,
  follow,
  prepareRun,
  trackRun,
} from './abort'
import {
  answerOf,
  isFresh,
  store,
  ttlOf,
} from './cache'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import { localCaches, nameOf } from './local-cache'
import {
  AnyMethod,
  FnDecorator,
  InstanceArgs,
  NotShared,
  SharedCacheArgs,
  SharedCacheDecorator,
  SharedCacheFnDecorator,
  TypedMethodDecorator,
} from './method.types'
import { isShared, sharedCache } from './shared-cache'
import { recordEvent } from './telemetry'

/**
 * @description The key of an instance's value in its local cache.
 */
const VALUE = 'value'

const buildInstance = (args?: Checkbox<InstanceArgs> | SharedCacheArgs): Wrap => {
  const name = nameOf('Method.Instance', args)

  if (isShared('Method.Instance', args)) {
    const shared = args

    return (method, scope) => {
      const resolve = sharedCache('Method.Instance', shared, method, scope)

      return call => resolve({ call })
    }
  }

  const { ttl_ms } = args || {}
  const ttl = ttlOf(ttl_ms)

  const foundationScope = scopeOf('Method.Instance', args?.scope)

  return (method, scope) => {
    const cacheOf = localCaches({
      keyed: false,
      name,
      scope: foundationScope,
      ttl,
    })

    return call => {
      const { signal } = call.context
      const aborted = abortedCall(signal)

      if (aborted) return aborted

      const cache = cacheOf(scope.ownerOf(call.self))
      const cached = cache.get(VALUE)

      const answer = cached && isFresh(cached, ttl) ? answerOf(cached) : 'miss'

      recordEvent(foundationScope, {
        decorator: 'Method.Instance',
        function: scope.functionOf(call.self),
        name: 'cache',
        result: answer,
        scope: foundationScope.name,
      })

      if (cached && answer !== 'miss') return follow(cached.value, signal)

      const prepared = prepareRun(call.context)
      const value = method({
        ...call,
        context: prepared.context,
      })

      trackRun(value, prepared.run)
      store(cache, VALUE, value)

      return follow(value, signal)
    }
  }
}

/**
 * @description Caches the method's first result per instance (per class for a static method) and returns it
 * on every later call; the arguments of later calls are ignored. A promise is shared by concurrent calls,
 * kept once resolved and dropped if it rejects, so the next call runs again; a sync throw is not cached.
 * With `ttl_ms`, a result expires `ttl_ms` after it was cached, and the scope's cache sweep drops it from memory
 * (`scope.setCacheSweep`). With `name`, `Method.forget({ name })` drops the value of every instance before then.
 *
 * With `shared`, the result goes to a `CacheStore` instead, under `{ name: shared }`, for `ttl_ms`: every
 * instance in every process reads it. Only async methods; `ttl_ms` is required. Concurrent calls in one
 * process share one promise; a result is returned as the store gives it back (JSON, so a `Date` becomes a
 * string), and a result JSON cannot encode is returned but not stored. A failing store counts as a miss or a
 * skipped write; no store set with `TsFoundation.setStore` rejects with `TypeFailure`.
 *
 * @example
 *
 * ```ts
 * class Storage {
 *
 *   @Method.Instance()
 *   client (): S3Client { … }
 *
 *   @Method.Instance({
 *     name: 'storage.token',
 *     ttl_ms: 60_000,
 *   })
 *   async token (): Promise<string> { … }
 *
 *   @Method.Instance({
 *     shared: 'storage.config',
 *     ttl_ms: 300_000,
 *   })
 *   async config (): Promise<Config> { … }
 *
 * }
 * ```
 */
export function Instance (args?: Checkbox<InstanceArgs> & NotShared): TypedMethodDecorator<AnyMethod>
export function Instance<T = any> (args: SharedCacheArgs<T>): SharedCacheDecorator<T>
export function Instance (args?: Checkbox<InstanceArgs> | SharedCacheArgs): TypedMethodDecorator<AnyMethod> {
  return decorate(buildInstance(args))
}

/**
 * @description The function form of `Method.Instance`: `Fn.Instance(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function InstanceFn (args?: Checkbox<InstanceArgs> & NotShared): FnDecorator<AnyMethod>
export function InstanceFn<T = any> (args: SharedCacheArgs<T>): SharedCacheFnDecorator<T>
export function InstanceFn (args?: Checkbox<InstanceArgs> | SharedCacheArgs): FnDecorator<AnyMethod> {
  return decorateFn(buildInstance(args))
}
