import { OperationAbortedIssue, TypeFailure } from '../../exceptions'
import { scopeOf } from '../../lifecycle/lib/scope'
import { Checkbox } from '../../types'

import { checkSignal } from './abort'
import { checkBy, groupOf } from './by'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  GroupedDecorator,
  GroupedFnDecorator,
  SharedSingleArgs,
  SharedSingleErrorArgs,
  SingleArgs,
  SingleByArgs,
  SingleDecorator,
  SingleErrorArgs,
  SingleFnDecorator,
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

type SingleOptions =
  | Checkbox<SingleArgs>
  | SharedSingleArgs
  | SharedSingleErrorArgs
  | SingleByArgs<unknown[]>
  | SingleErrorArgs

/**
 * @description The calls running in this process: `start` claims an instance's group, `false` when a call already
 * holds it; `end` frees it.
 */
type Runs = {
  end: (owner: object, id: string | undefined) => void
  start: (owner: object, id: string | undefined) => boolean
}

const ownerRuns = (): Runs => {
  const running = new WeakSet<object>()

  return {
    end: owner => { running.delete(owner) },
    start: owner => {
      if (running.has(owner)) return false

      running.add(owner)

      return true
    },
  }
}

/**
 * @description `Runs` per instance and group; an instance's entry leaves once none of its groups runs.
 */
const groupRuns = (): Runs => {
  const running = new WeakMap<object, Set<string | undefined>>()

  return {
    end: (owner, id) => {
      const ids = running.get(owner)

      ids?.delete(id)

      if (ids && !ids.size) running.delete(owner)
    },
    start: (owner, id) => {
      const ids = running.get(owner) ?? new Set<string | undefined>()

      if (ids.has(id)) return false

      ids.add(id)
      running.set(owner, ids)

      return true
    },
  }
}

const buildSingle = (args?: SingleOptions): Wrap => {
  const { by, error } = (args || {}) as Partial<SingleByArgs<unknown[]>> & { error?: boolean }
  const foundationScope = scopeOf(DECORATOR, args?.scope)

  checkBy(DECORATOR, by)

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
      const running = new Set<string | undefined>()

      return async call => {
        checkSignal(call.context.signal)

        const fn = scope.functionOf(call.self)
        const id = groupOf(DECORATOR, by, call.params)

        if (running.has(id)) return skip(fn)

        running.add(id)

        try {
          const asked = Date.now()
          const lease = await acquireLease({
            decorator: DECORATOR,
            id,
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
          running.delete(id)
        }
      }
    }
  }

  return (method, scope) => {
    const runs = by ? groupRuns() : ownerRuns()

    return async call => {
      checkSignal(call.context.signal)

      const owner = scope.ownerOf(call.self)
      const id = groupOf(DECORATOR, by, call.params)

      if (!runs.start(owner, id)) return skip(scope.functionOf(call.self))

      try {
        return await method(call)
      }
      finally {
        runs.end(owner, id)
      }
    }
  }
}

/**
 * @description Runs one call of the method at a time, per instance. A call made while another runs on the
 * same instance resolves to `undefined` without running, or, with `error: true`, throws
 * `OperationAbortedIssue`.
 *
 * `by` puts each call in a group of its own, one run at a time per instance and value: it takes the method's
 * arguments as the caller passed them and returns a string, else the call throws `TypeFailure`; a `by` that throws
 * rejects the call with its error. A group leaves memory once no call runs in it.
 *
 * `Single` skips a call made while another runs; to make it wait for its turn instead, use `Method.Concurrency`.
 *
 * With `shared`, one call runs at a time across every instance in every process: a lease on the `LockStore`
 * key `{ name: shared }`, `{ name: shared, id: <group> }` with `by`, held for `ttl_ms` (30 s by default) and
 * renewed every `ttl_ms / 3` while the method runs, so a process that dies blocks the key for at most `ttl_ms`. A
 * call made while the key is held, in this process or another, is skipped as above. A failing store rejects with
 * `StoreFailure` and the method does not run; no store set with `TsFoundation.setStore` rejects with
 * `TypeFailure`. A lost lease does not stop the method. Without fencing, a pause longer than `ttl_ms` (a long GC
 * pause, a store failover) can let two runs overlap.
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
 *     by: (account: string) => account,
 *     shared: 'sync.reports',
 *     ttl_ms: 60_000,
 *   })
 *   async import (account: string): Promise<void> { … }
 *
 * }
 * ```
 */
export function Single<P extends unknown[] = unknown[]> (args: SingleErrorArgs<P>): GroupedDecorator<P>
export function Single (args?: Checkbox<SingleArgs>): SingleDecorator
export function Single<P extends unknown[]> (args: SingleByArgs<P>): SingleDecorator<P>
export function Single<P extends unknown[] = unknown[]> (args: SharedSingleErrorArgs<P>): GroupedDecorator<P>
export function Single<P extends unknown[] = unknown[]> (args: SharedSingleArgs<P>): SingleDecorator<P>
export function Single (args?: SingleOptions): SingleDecorator | GroupedDecorator<unknown[]> {
  return decorate(buildSingle(args))
}

/**
 * @description The function form of `Method.Single`: `Fn.Single(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function SingleFn<P extends unknown[] = unknown[]> (args: SingleErrorArgs<P>): GroupedFnDecorator<P>
export function SingleFn (args?: Checkbox<SingleArgs>): SingleFnDecorator
export function SingleFn<P extends unknown[]> (args: SingleByArgs<P>): SingleFnDecorator<P>
export function SingleFn<P extends unknown[] = unknown[]> (args: SharedSingleErrorArgs<P>): GroupedFnDecorator<P>
export function SingleFn<P extends unknown[] = unknown[]> (args: SharedSingleArgs<P>): SingleFnDecorator<P>
export function SingleFn (args?: SingleOptions): SingleFnDecorator | GroupedFnDecorator<unknown[]> {
  return decorateFn(buildSingle(args))
}
