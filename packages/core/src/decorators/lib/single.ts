import { OperationAbortedIssue, TypeFailure } from '../../exceptions'
import { Checkbox } from '../../types'

import { decorate, isPromiseLike, ownerOf } from './decorate'
import {
  AsyncMethod,
  SharedSingleArgs,
  SharedSingleErrorArgs,
  SingleArgs,
  SingleDecorator,
  SingleErrorArgs,
  TypedMethodDecorator,
} from './method.types'
import {
  acquireLease,
  DEFAULT_LEASE_MS,
  isSharedLock,
  lockStoreOf,
} from './shared-lock'

const DECORATOR = 'Method.Single'

/**
 * @description Runs one call of the method at a time, per instance. A call made while another runs on the
 * same instance resolves to `undefined` without running, or, with `error: true`, throws
 * `OperationAbortedIssue`.
 *
 * With `shared`, one call runs at a time across every instance in every process: a lease on the `LockStore`
 * key `{ name: shared }`, held for `ttl_ms` (30 s by default) and renewed every `ttl_ms / 3` while the method
 * runs, so a process that dies blocks the key for at most `ttl_ms`. A call made while the key is held, in
 * this process or another, is skipped as above. A failing store rejects with `StoreFailure` and the method
 * does not run; no store passed nor registered with `TsFoundation.setup` rejects with `TypeFailure`. A lost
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
  const { error } = args || {}

  const skip = (): undefined => {
    if (error) throw new OperationAbortedIssue()

    return undefined
  }

  if (isSharedLock(DECORATOR, args)) {
    const { shared, ttl_ms = DEFAULT_LEASE_MS } = args
    const settings = args

    return decorate(method => {
      let running = false

      return async function (this: unknown, ...params: unknown[]): Promise<unknown> {
        if (running) return skip()

        running = true

        try {
          const lease = await acquireLease({
            decorator: DECORATOR,
            method: method.name,
            shared,
            store: lockStoreOf(DECORATOR, settings),
            ttl_ms,
          })

          if (!lease) return skip()

          try {
            const result = method.apply(this, params)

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
    })
  }

  return decorate(method => {
    const running = new WeakSet<object>()
    const detached = {}

    return async function (this: unknown, ...params: unknown[]): Promise<unknown> {
      const owner = ownerOf(this, detached)

      if (running.has(owner)) return skip()

      running.add(owner)

      try {
        return await method.apply(this, params)
      }
      finally {
        running.delete(owner)
      }
    }
  })
}
