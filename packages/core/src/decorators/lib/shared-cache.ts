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
import { SharedCacheArgs } from './method.types'
import { isPromiseLike } from './promise'
import { checkSharedKey } from './shared-lock'
import { recordEvent } from './telemetry'

type SharedCall = {
  call: Call
  id?: string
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
export const sharedCache = (decorator: string, args: SharedCacheArgs, method: Invoke, scope: Scope): SharedCache => {
  const { shared, ttl_ms } = args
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

    const hit = await read(cache, key)

    answer(call, hit ? 'hit' : 'miss')

    if (hit) return hit.value

    const result = method(call)

    if (!isPromiseLike(result)) {
      throw new TypeFailure({ message: `${ decorator }({ shared }) needs a method that returns a promise` })
    }

    const value = await result
    const encoded = encodeValue(value)

    if (encoded === undefined) return value

    await write(cache, key, ttl_ms, encoded)

    return decodeValue(encoded)?.value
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
