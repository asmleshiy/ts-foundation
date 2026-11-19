import { TypeFailure } from '../../exceptions'
import { scopeOf, storeOf, TsFoundationScope } from '../../lifecycle/lib/scope'
import { CacheStore, LockStore, StoreKey } from '../../stores'

import {
  abortableSleep,
  abortedCall,
  followPromise,
  prepareRun,
  trackRun,
} from './abort'
import {
  Call,
  decorate,
  decorateFn,
  Invoke,
  Scope,
  Wrap,
} from './decorate'
import {
  NotShared,
  OnceArgs,
  OnceDecorator,
  OnceFnDecorator,
  SharedOnceArgs,
  SharedOnceDecorator,
  SharedOnceFnDecorator,
} from './method.types'
import { isPromiseLike } from './promise'
import {
  acquireLease,
  checkPositive,
  checkSharedKey,
  DEFAULT_LEASE_MS,
  toStoreFailure,
} from './shared-lock'
import { recordEvent } from './telemetry'

const DECORATOR = 'Method.Once'
const POLL_MS = 500

type State = {
  async: boolean
  pending?: Promise<void>
}

type Stores = {
  cache: CacheStore
  lock: LockStore
}

const isSharedOnce = (args: OnceArgs | SharedOnceArgs | undefined): args is SharedOnceArgs => {
  if (!args || !('shared' in args)) return false

  const { done_ttl_ms, shared, ttl_ms } = args

  checkSharedKey(DECORATOR, shared)
  checkPositive(DECORATOR, 'ttl_ms', ttl_ms)
  checkPositive(DECORATOR, 'done_ttl_ms', done_ttl_ms)

  return true
}

const storesOf = (shared: string, scope: TsFoundationScope): Stores => {
  const cache = storeOf('cache', scope)
  const lock = storeOf('lock', scope)

  if (!cache || !lock) {
    throw new TypeFailure({
      message: `${ DECORATOR }({ shared: '${ shared }' }) needs a cache and a lock store: set them on the scope '${ scope.name }'`,
    })
  }

  return {
    cache,
    lock,
  }
}

const sharedOnce = (args: SharedOnceArgs, method: Invoke, scope: Scope): Invoke => {
  const { done_ttl_ms, shared, ttl_ms = DEFAULT_LEASE_MS } = args
  const foundationScope = scopeOf(DECORATOR, args.scope)
  const marker: StoreKey = {
    id: 'done',
    name: shared,
  }
  const failure = (cause: unknown): Error => toStoreFailure({
    cause,
    decorator: DECORATOR,
    method: scope.name,
    shared,
  })

  let doneAt: number | undefined
  let pending: Promise<void> | undefined

  const isDone = (): boolean =>
    doneAt !== undefined && (done_ttl_ms === undefined || Date.now() - doneAt < done_ttl_ms)

  const hasMarker = async ({ cache }: Stores): Promise<boolean> => {
    try {
      return await cache.get({ key: marker }) !== undefined
    }
    catch (cause) {
      throw failure(cause)
    }
  }

  const setMarker = async ({ cache }: Stores): Promise<void> => {
    try {
      await cache.set({
        key: marker,
        ttl_ms: done_ttl_ms,
        value: new Date().toISOString(),
      })
    }
    catch (cause) {
      throw failure(cause)
    }
  }

  const runLocked = async (stores: Stores, call: Call, asked: number): Promise<boolean> => {
    const lease = await acquireLease({
      decorator: DECORATOR,
      method: scope.name,
      shared,
      store: stores.lock,
      ttl_ms,
    })

    if (!lease) return false

    recordEvent(foundationScope, {
      decorator: DECORATOR,
      function: scope.functionOf(call.self),
      name: 'locked',
      scope: foundationScope.name,
      wait_ms: Date.now() - asked,
    })

    try {
      if (await hasMarker(stores)) return true

      const result = method(call)

      if (!isPromiseLike(result)) {
        throw new TypeFailure({ message: `${ DECORATOR }({ shared }) needs a method that returns a promise` })
      }

      await result
      await setMarker(stores)

      return true
    }
    finally {
      await lease.release()
    }
  }

  const run = async (call: Call): Promise<void> => {
    const stores = storesOf(shared, foundationScope)
    const asked = Date.now()

    while (!await hasMarker(stores) && !await runLocked(stores, call, asked)) {
      await abortableSleep(POLL_MS, call.context.signal)
    }

    doneAt = Date.now()
  }

  return call => {
    const { signal } = call.context
    const aborted = abortedCall(signal)

    if (aborted) return aborted
    if (isDone()) return Promise.resolve()
    if (pending) return followPromise(pending, signal)

    const prepared = prepareRun(call.context)
    const started = run({
      ...call,
      context: prepared.context,
    })
    const settle = (): void => { pending = undefined }

    trackRun(started, prepared.run)
    pending = started
    started.then(settle, settle)

    return followPromise(started, signal)
  }
}

const buildOnce = (args?: OnceArgs | SharedOnceArgs): Wrap => {
  if (isSharedOnce(args)) {
    const shared = args

    return (method, scope) => sharedOnce(shared, method, scope)
  }

  scopeOf(DECORATOR, args?.scope)

  return (method, scope) => {
    const states = new WeakMap<object, State>()

    return call => {
      const { signal } = call.context
      const aborted = abortedCall(signal)

      if (aborted) return aborted

      const owner = scope.ownerOf(call.self)
      const state = states.get(owner)

      if (state?.pending) return followPromise(state.pending, signal)
      if (state) return state.async ? Promise.resolve() : undefined

      const prepared = prepareRun(call.context)
      const result = method({
        ...call,
        context: prepared.context,
      })

      if (!isPromiseLike(result)) {
        trackRun(result, prepared.run)
        states.set(owner, { async: false })

        return undefined
      }

      const pending = Promise
        .resolve(result)
        .then(
          () => { states.set(owner, { async: true }) },
          (e: unknown) => {
            states.delete(owner)
            throw e
          },
        )

      trackRun(pending, prepared.run)
      states.set(owner, {
        async: true,
        pending,
      })

      return followPromise(pending, signal)
    }
  }
}

/**
 * @description Runs the method until a call succeeds, per instance (per class for a static method); later
 * calls do nothing and return `undefined`, or a resolved promise for an async method. Concurrent calls of an
 * async method share the pending run; a throw or a rejection does not count, so the next call runs again.
 *
 * With `shared`, the method succeeds once across every instance in every process. A success leaves a done
 * marker in the `CacheStore` (`{ name: shared, id: 'done' }`, forever, or for `done_ttl_ms`); a call that
 * finds it resolves without running. A run holds a lease on the `LockStore` key `{ name: shared }` (`ttl_ms`,
 * 30 s by default, renewed while it runs); a call made while another process runs it waits, checking every
 * 500 ms, until the marker appears or the lock is free, so it resolves only once the method has succeeded
 * somewhere. Concurrent calls in one process share one run. A rejection leaves no marker, so the next call,
 * in any process, runs again. A failing store rejects with `StoreFailure`; no store set with
 * `TsFoundation.setStore` rejects with `TypeFailure`. Only async methods returning `Promise<void>`.
 *
 * @example
 *
 * ```ts
 * class Listener {
 *
 *   @Method.Once()
 *   async init (): Promise<void> { … }
 *
 *   @Method.Once({ shared: 'listener.webhooks' })
 *   async register (): Promise<void> { … }
 *
 * }
 * ```
 */
export function Once (args?: OnceArgs & NotShared): OnceDecorator
export function Once (args: SharedOnceArgs): SharedOnceDecorator
export function Once (args?: OnceArgs | SharedOnceArgs): OnceDecorator | SharedOnceDecorator {
  return decorate(buildOnce(args))
}

/**
 * @description The function form of `Method.Once`: `Fn.Once(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function OnceFn (args?: OnceArgs & NotShared): OnceFnDecorator
export function OnceFn (args: SharedOnceArgs): SharedOnceFnDecorator
export function OnceFn (args?: OnceArgs | SharedOnceArgs): OnceFnDecorator | SharedOnceFnDecorator {
  return decorateFn(buildOnce(args))
}
