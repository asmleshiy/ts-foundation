import { TypeFailure } from '../../exceptions'
import { storeOf } from '../../lifecycle/lib/stores-registry'
import { CacheStore, StoreKey } from '../../stores'
import { decodeValue, encodeValue } from '../../stores/lib/codec'

import {
  abortedCall,
  followPromise,
  prepareRun,
  trackRun,
} from './abort'
import { isPromiseLike, Method } from './decorate'
import { SharedCacheArgs } from './method.types'
import { checkSharedKey } from './shared-lock'

type SharedCall = {
  id?: string
  params: unknown[]
  self: unknown
}

export type SharedCache = (call: SharedCall) => Promise<unknown>

/**
 * @description `true` when the args ask for shared mode (`shared` given); then they are checked:
 * `shared` must be a non-empty string and `ttl_ms` a positive number, else `TypeFailure`.
 */
export const isShared = (decorator: string, args: object | undefined): args is SharedCacheArgs => {
  if (!args || !('shared' in args)) return false

  const { shared, ttl_ms } = args as Partial<SharedCacheArgs>

  checkSharedKey(decorator, shared)

  if (typeof ttl_ms !== 'number' || !(ttl_ms > 0)) {
    throw new TypeFailure({ message: `${ decorator }({ shared }) needs a positive ttl_ms` })
  }

  return true
}

const read = async (cache: CacheStore, key: StoreKey): Promise<{ value: unknown } | undefined> => {
  try {
    const encoded = await cache.get({ key })

    return encoded === undefined ? undefined : decodeValue(encoded)
  }
  catch {
    return undefined
  }
}

const write = async (cache: CacheStore, key: StoreKey, ttl_ms: number, value: string): Promise<void> => {
  try {
    await cache.set({
      key,
      ttl_ms,
      value,
    })
  }
  catch {
    // a cache fails open: the result is returned uncached
  }
}

/**
 * @description The shared-mode call of one decorated method: concurrent calls with the same `id` share one
 * promise; a hit is decoded from the store; a miss runs the method, stores its encoded result with `ttl_ms`
 * and returns the decoded copy. A store error counts as a miss or a skipped write; no store at all, or a
 * method that returns a non-promise, rejects with `TypeFailure`.
 */
export const sharedCache = (decorator: string, args: SharedCacheArgs, method: Method): SharedCache => {
  const { shared, ttl_ms } = args
  const pending = new Map<string, Promise<unknown>>()

  const resolve = async ({ id, params, self }: SharedCall): Promise<unknown> => {
    const cache = storeOf('cache')

    if (!cache) {
      throw new TypeFailure({
        message: `${ decorator }({ shared: '${ shared }' }) needs a cache store: register one with TsFoundation.setup`,
      })
    }

    const key: StoreKey = { name: shared }

    if (id !== undefined) key.id = id

    const hit = await read(cache, key)

    if (hit) return hit.value

    const result = method.apply(self, params)

    if (!isPromiseLike(result)) {
      throw new TypeFailure({ message: `${ decorator }({ shared }) needs a method that returns a promise` })
    }

    const value = await result
    const encoded = encodeValue(value)

    if (encoded === undefined) return value

    await write(cache, key, ttl_ms, encoded)

    return decodeValue(encoded)?.value
  }

  return call => {
    const aborted = abortedCall(call.params)

    if (aborted) return aborted

    const flight = call.id ?? ''
    const known = pending.get(flight)

    if (known) return followPromise(known, call.params)

    const prepared = prepareRun(call.params)
    const promise = resolve({
      ...call,
      params: prepared.params,
    })
    const settle = (): void => { pending.delete(flight) }

    trackRun(promise, prepared.run)
    pending.set(flight, promise)
    promise.then(settle, settle)

    return followPromise(promise, call.params)
  }
}
