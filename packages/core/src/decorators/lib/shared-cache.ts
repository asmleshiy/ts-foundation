import { TypeFailure } from '../../exceptions'
import { scopeOf, storeOf } from '../../lifecycle/lib/scope'
import { CacheStore, StoreKey } from '../../stores'
import { decodeValue, encodeValue } from '../../stores/lib/codec'

import {
  abortedCall,
  followPromise,
  prepareRun,
  trackRun,
} from './abort'
import {
  Call,
  Invoke,
  Scope,
} from './decorate'
import { Serializer, SharedCacheArgs } from './method.types'
import { isPromiseLike } from './promise'
import { checkSharedKey } from './shared-lock'
import { recordEvent } from './telemetry'

type SharedCall = {
  call: Call
  id?: string
}

export type SharedCache = (call: SharedCall) => Promise<unknown>

/**
 * @description The cache key of `shared` and the serializer its results go through, the result as is without one.
 */
type Shared = {
  key: string
  serializer: Serializer<unknown>
}

const AS_IS: Serializer<unknown> = {
  decode: value => value,
  encode: value => value,
}

/**
 * @description The key and serializer of `shared`: a string, or `{ key }` alone or with `decode` and `encode`
 * functions; anything else throws `TypeFailure`.
 */
const sharedOf = (decorator: string, shared: unknown): Shared => {
  if (typeof shared !== 'object' || shared === null) {
    checkSharedKey(decorator, shared)

    return {
      key: shared as string,
      serializer: AS_IS,
    }
  }

  const { decode, encode, key } = shared as Partial<Record<'decode' | 'encode' | 'key', unknown>>

  checkSharedKey(decorator, key)

  if (decode === undefined && encode === undefined) {
    return {
      key: key as string,
      serializer: AS_IS,
    }
  }

  if (typeof decode !== 'function' || typeof encode !== 'function') {
    throw new TypeFailure({ message: `${ decorator }({ shared }) takes decode and encode functions together` })
  }

  return {
    key: key as string,
    serializer: {
      decode: decode as Serializer<unknown>['decode'],
      encode: encode as Serializer<unknown>['encode'],
    },
  }
}

/**
 * @description `true` when the args ask for shared mode (`shared` given); then they are checked: `shared` must be a
 * key (a non-empty string without `{` or `}`), or `{ key }` alone or with `decode` and `encode` functions, and
 * `ttl_ms` a positive number, else `TypeFailure`.
 */
export const isShared = (decorator: string, args: object | undefined): args is SharedCacheArgs => {
  if (!args || !('shared' in args)) return false

  const { shared, ttl_ms } = args as Partial<SharedCacheArgs>

  sharedOf(decorator, shared)

  if (typeof ttl_ms !== 'number' || !(ttl_ms > 0)) {
    throw new TypeFailure({ message: `${ decorator }({ shared }) needs a positive ttl_ms` })
  }

  return true
}

/**
 * @description A value encoded for the store; `undefined` when the serializer or JSON cannot encode it.
 */
const stored = (serializer: Serializer<unknown>, value: unknown): string | undefined => {
  try {
    return encodeValue(serializer.encode(value))
  }
  catch {
    return undefined
  }
}

/**
 * @description A stored value decoded; `undefined` when it is no envelope or the serializer throws on it.
 */
const restored = (serializer: Serializer<unknown>, encoded: string): { value: unknown } | undefined => {
  const decoded = decodeValue(encoded)

  if (!decoded) return undefined

  try {
    return { value: serializer.decode(decoded.value) }
  }
  catch {
    return undefined
  }
}

const read = async (cache: CacheStore, key: StoreKey, serializer: Serializer<unknown>): Promise<{ value: unknown } | undefined> => {
  let encoded: string | undefined

  try {
    encoded = await cache.get({ key })
  }
  catch {
    return undefined
  }

  return encoded === undefined ? undefined : restored(serializer, encoded)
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
 * and returns the decoded copy. With `shared: { key, decode, encode }`, a result is stored through `encode` and read
 * back through `decode`; a stored value `decode` throws on is a miss, a result `encode` throws on is returned uncached. A store
 * error counts as a miss or a skipped write; no store at all, or a method that returns a non-promise, rejects with
 * `TypeFailure`.
 */
export const sharedCache = (decorator: string, args: SharedCacheArgs, method: Invoke, scope: Scope): SharedCache => {
  const { ttl_ms } = args
  const { key: shared, serializer } = sharedOf(decorator, args.shared)
  const foundationScope = scopeOf(decorator, args.scope)
  const pending = new Map<string, Promise<unknown>>()

  const answer = (call: Call, result: 'hit' | 'miss' | 'shared'): void => recordEvent(foundationScope, {
    decorator,
    function: scope.functionOf(call.self),
    name: 'cache',
    result,
    scope: foundationScope.name,
  })

  const resolve = async ({ call, id }: SharedCall): Promise<unknown> => {
    const cache = storeOf('cache', foundationScope)

    if (!cache) {
      throw new TypeFailure({
        message: `${ decorator }({ shared: '${ shared }' }) needs a cache store: set one on the scope '${ foundationScope.name }'`,
      })
    }

    const key: StoreKey = { name: shared }

    if (id !== undefined) key.id = id

    const hit = await read(cache, key, serializer)

    answer(call, hit ? 'hit' : 'miss')

    if (hit) return hit.value

    const result = method(call)

    if (!isPromiseLike(result)) {
      throw new TypeFailure({ message: `${ decorator }({ shared }) needs a method that returns a promise` })
    }

    const value = await result
    const encoded = stored(serializer, value)

    if (encoded === undefined) return value

    await write(cache, key, ttl_ms, encoded)

    return (restored(serializer, encoded) ?? { value }).value
  }

  return ({ call, id }) => {
    const { signal } = call.context
    const aborted = abortedCall(signal)

    if (aborted) return aborted

    const flight = id ?? ''
    const known = pending.get(flight)

    if (known) {
      answer(call, 'shared')

      return followPromise(known, signal)
    }

    const prepared = prepareRun(call.context)
    const promise = resolve({
      call: {
        ...call,
        context: prepared.context,
      },
      id,
    })
    const settle = (): void => { pending.delete(flight) }

    trackRun(promise, prepared.run)
    pending.set(flight, promise)
    promise.then(settle, settle)

    return followPromise(promise, signal)
  }
}
