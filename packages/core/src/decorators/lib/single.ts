import { OperationAbortedIssue, TypeFailure } from '../../exceptions'
import { scopeOf } from '../../lifecycle/lib/scope'
import { Checkbox } from '../../types'

import { checkSignal } from './abort'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  AsyncMethod,
  FnDecorator,
  SharedSingleArgs,
  SharedSingleErrorArgs,
  SingleArgs,
  SingleDecorator,
  SingleErrorArgs,
  SingleFnDecorator,
  TypedMethodDecorator,
} from './method.types'
import { isPromiseLike } from './promise'
import {
  acquireLease,
  DEFAULT_LEASE_MS,
  isSharedLock,
  lockStoreOf,
} from './shared-lock'
import { recordEvent } from './telemetry'

const DECORATOR = 'Method.Single'

const buildSingle = (args?: Checkbox<SingleArgs> | SharedSingleArgs | SharedSingleErrorArgs): Wrap => {
  const { error } = args || {}
  const foundationScope = scopeOf(DECORATOR, args?.scope)

  const skip = (fn: string): undefined => {
    recordEvent(foundationScope, {
      decorator: DECORATOR,
      function: fn,
      name: 'skipped',
      scope: foundationScope.name,
    })

    if (error) throw new OperationAbortedIssue()

    return undefined
  }

  if (isSharedLock(DECORATOR, args)) {
    const { shared, ttl_ms = DEFAULT_LEASE_MS } = args

    return (method, scope) => {
      let running = false

      return async call => {
        checkSignal(call.context.signal)

        const fn = scope.functionOf(call.self)

        if (running) return skip(fn)

        running = true

        try {
          const asked = Date.now()
          const lease = await acquireLease({
            decorator: DECORATOR,
            method: scope.name,
            shared,
            store: lockStoreOf(DECORATOR, shared, foundationScope),
            ttl_ms,
          })

          if (!lease) return skip(fn)

          recordEvent(foundationScope, {
            decorator: DECORATOR,
            function: fn,
            name: 'locked',
            scope: foundationScope.name,
            wait_ms: Date.now() - asked,
          })

          try {
            const result = method(call)

            if (!isPromiseLike(result)) {
              throw new TypeFailure({ message: `${ DECORATOR }({ shared }) needs a method that returns a promise` })
            }

            return await result
          }
          finally {
            await lease.release()
          }
        }
        finally {
          running = false
        }
      }
    }
  }

  return (method, scope) => {
    const running = new WeakSet<object>()

    return async call => {
      checkSignal(call.context.signal)

      const owner = scope.ownerOf(call.self)

      if (running.has(owner)) return skip(scope.functionOf(call.self))

      running.add(owner)

      try {
        return await method(call)
      }
      finally {
        running.delete(owner)
      }
    }
  }
}

/**
 * @description Runs one call of the method at a time, per instance. A call made while another runs on the
 * same instance resolves to `undefined` without running, or, with `error: true`, throws
 * `OperationAbortedIssue`.
 *
 * With `shared`, one call runs at a time across every instance in every process: a lease on the `LockStore`
 * key `{ name: shared }`, held for `ttl_ms` (30 s by default) and renewed every `ttl_ms / 3` while the method
 * runs, so a process that dies blocks the key for at most `ttl_ms`. A call made while the key is held, in
 * this process or another, is skipped as above. A failing store rejects with `StoreFailure` and the method
 * does not run; no store set with `TsFoundation.setStore` rejects with `TypeFailure`. A lost
 * lease does not stop the method. Without fencing, a pause longer than `ttl_ms` (a long GC pause, a store
 * failover) can let two runs overlap.
 *
 * @example
 *
 * ```ts
 * class Sync {
 *
 *   @Method.Single()
 *   async run (): Promise<void> { … }
 *
 *   @Method.Single({ error: true })
 *   async pull (): Promise<Report> { … }
 *
 *   @Method.Single({
 *     shared: 'sync.reports',
 *     ttl_ms: 60_000,
 *   })
 *   async import (): Promise<void> { … }
 *
 * }
 * ```
 */
export function Single (args: SingleErrorArgs): TypedMethodDecorator<AsyncMethod>
export function Single (args?: Checkbox<SingleArgs>): SingleDecorator
export function Single (args: SharedSingleErrorArgs): TypedMethodDecorator<AsyncMethod>
export function Single (args: SharedSingleArgs): SingleDecorator
export function Single (
  args?: Checkbox<SingleArgs> | SharedSingleArgs | SharedSingleErrorArgs,
): SingleDecorator | TypedMethodDecorator<AsyncMethod> {
  return decorate(buildSingle(args))
}

/**
 * @description The function form of `Method.Single`: `Fn.Single(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function SingleFn (args: SingleErrorArgs): FnDecorator<AsyncMethod>
export function SingleFn (args?: Checkbox<SingleArgs>): SingleFnDecorator
export function SingleFn (args: SharedSingleErrorArgs): FnDecorator<AsyncMethod>
export function SingleFn (args: SharedSingleArgs): SingleFnDecorator
export function SingleFn (
  args?: Checkbox<SingleArgs> | SharedSingleArgs | SharedSingleErrorArgs,
): SingleFnDecorator | FnDecorator<AsyncMethod> {
  return decorateFn(buildSingle(args))
}
