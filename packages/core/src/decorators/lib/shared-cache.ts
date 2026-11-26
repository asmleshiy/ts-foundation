import { TypeFailure } from '../../exceptions'
import { scopeOf, storeOf } from '../../lifecycle/lib/scope'
import {
  CacheEntry,
  CacheSetArgs,
  CacheStore,
  StoreKey,
} from '../../stores'
import {
  Decoded,
  decodeValue,
  encodeValue,
} from '../../stores/lib/codec'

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

type ResolveArgs = {
  cache: CacheStore | undefined
  call: Call
  key: StoreKey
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
const restored = (serializer: Serializer<unknown>, encoded: string): Decoded | undefined => {
  const decoded = decodeValue(encoded)

  if (!decoded) return undefined

  try {
    return { value: serializer.decode(decoded.value) }
  }
  catch {
    return undefined
  }
}

/**
 * @description The pending runs of each `shared` name in this process: the map of every decorated method or wrapper
 * with a run in flight, keyed by id.
 */
const inFlight = new Map<string, Set<Map<string, Promise<unknown>>>>()

const track = (shared: string, pending: Map<string, Promise<unknown>>): void => {
  const known = inFlight.get(shared)

  if (known) known.add(pending)
  else inFlight.set(shared, new Set([pending]))
}

const untrack = (shared: string, pending: Map<string, Promise<unknown>>): void => {
  inFlight.get(shared)?.delete(pending)
}

/**
 * @description Detaches this process's runs in flight for `shared` and `id`, in every scope: the calls that joined
 * them keep their result, a later call starts a new run.
 */
export const detachRuns = (shared: string, id: string | undefined): void => {
  inFlight.get(shared)?.forEach(pending => {
    pending.delete(id ?? '')

    if (!pending.size) untrack(shared, pending)
  })
}

/**
 * @description The entry and generation in the store; `undefined` when the store fails.
 */
const read = async (cache: CacheStore, key: StoreKey): Promise<CacheEntry | undefined> => {
  try {
    return await cache.get({ key })
  }
  catch {
    return undefined
  }
}

/**
 * @description Writes a value while `generation` is still current; a refused write or a store error leaves the
 * result uncached.
 */
const write = async (cache: CacheStore, args: Required<CacheSetArgs>): Promise<void> => {
  try {
    await cache.set(args)
  }
  catch {
    // a cache fails open: the result is returned uncached
  }
}

/**
 * @description The shared-mode call of one decorated method: concurrent calls with the same `id` share one run in
 * the process; a hit is decoded from the store; a miss runs the method, stores its encoded result with `ttl_ms`
 * and returns the decoded copy. The write goes through only while the generation read with the entry is current,
 * so a run started before `Method.forget` does not write its result after it; `Method.forget` also detaches the
 * runs in flight for its key, so a later call starts a new run.
 *
 * With `shared: { key, decode, encode }`, a result is stored through `encode` and read back through `decode`; a
 * stored value `decode` throws on is a miss, a result `encode` throws on is returned uncached. A failed read counts
 * as a miss and skips the write, which could otherwise bring back a forgotten value; a failed write is skipped. No
 * store at all, or a method that returns a non-promise, rejects with `TypeFailure`.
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

  const resolve = async ({ cache, call, key }: ResolveArgs): Promise<unknown> => {
    if (!cache) {
      throw new TypeFailure({
        message: `${ decorator }({ shared: '${ shared }' }) needs a cache store: set one on the scope '${ foundationScope.name }'`,
      })
    }

    const entry = await read(cache, key)
    const hit = entry?.value === undefined ? undefined : restored(serializer, entry.value)

    answer(call, hit ? 'hit' : 'miss')

    if (hit) return hit.value

    const result = method(call)

    if (!isPromiseLike(result)) {
      throw new TypeFailure({ message: `${ decorator }({ shared }) needs a method that returns a promise` })
    }

    const value = await result
    const encoded = stored(serializer, value)

    if (encoded === undefined) return value

    if (entry) {
      await write(cache, {
        generation: entry.generation,
        key,
        ttl_ms,
        value: encoded,
      })
    }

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

    const cache = storeOf('cache', foundationScope)
    const key: StoreKey = { name: shared }

    if (id !== undefined) key.id = id

    const prepared = prepareRun(call.context)
    const promise = resolve({
      cache,
      call: {
        ...call,
        context: prepared.context,
      },
      key,
    })
    const settle = (): void => {
      if (pending.get(flight) !== promise) return

      pending.delete(flight)

      if (!pending.size) untrack(shared, pending)
    }

    trackRun(promise, prepared.run)
    pending.set(flight, promise)

    if (pending.size === 1) track(shared, pending)

    promise.then(settle, settle)

    return followPromise(promise, signal)
  }
}
