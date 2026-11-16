import { Checkbox } from '../../types'

import {
  Entry,
  isFresh,
  store,
  ttlOf,
} from './cache'
import { decorate, ownerOf } from './decorate'
import { AnyMethod, InstanceArgs, TypedMethodDecorator } from './method.types'

/**
 * @description Caches the method's first result per instance (per class for a static method) and returns it
 * on every later call; the arguments of later calls are ignored. A promise is shared by concurrent calls,
 * kept once resolved and dropped if it rejects, so the next call runs again; a sync throw is not cached.
 * With `ttl_ms`, a result expires `ttl_ms` after it was cached.
 *
 * @example
 *
 * ```ts
 * class Storage {
 *
 *   @Method.Instance()
 *   client (): S3Client { … }
 *
 *   @Method.Instance({ ttl_ms: 60_000 })
 *   async token (): Promise<string> { … }
 *
 * }
 * ```
 */
export function Instance (args?: Checkbox<InstanceArgs>): TypedMethodDecorator<AnyMethod> {
  const { ttl_ms } = args || {}
  const ttl = ttlOf(ttl_ms)

  return decorate(method => {
    const cache = new WeakMap<object, Entry>()
    const detached = {}

    return function (this: unknown, ...params: unknown[]): unknown {
      const owner = ownerOf(this, detached)
      const cached = cache.get(owner)

      if (cached && isFresh(cached, ttl)) return cached.value

      const value = method.apply(this, params)

      store(cache, owner, value)

      return value
    }
  })
}
