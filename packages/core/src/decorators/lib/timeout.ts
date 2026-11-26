import { OperationTimedOutIssue, TypeFailure } from '../../exceptions'
import { scopeOf } from '../../lifecycle/lib/scope'

import { canceledBy } from './abort'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  AsyncMethod,
  FnDecorator,
  TimeoutArgs,
  TypedMethodDecorator,
} from './method.types'
import { recordEvent } from './telemetry'

const DECORATOR = 'Method.Timeout'

type Timer = ReturnType<typeof setTimeout>

type Pending = {
  at_ms: number
  expire: () => void
  next: Pending | undefined
  previous: Pending | undefined
}

/**
 * @description The pending calls of one decorated method, oldest first, behind one timer: the calls share
 * `timeout_ms`, so they expire in the order they started. With none pending, no timer is set.
 */
class Deadlines {

  readonly #timeout_ms: number

  #firing = false
  #first: Pending | undefined
  #last: Pending | undefined
  #timer: Timer | undefined

  constructor (timeout_ms: number) {
    this.#timeout_ms = timeout_ms
  }

  add (expire: () => void): Pending {
    const pending: Pending = {
      at_ms: performance.now() + this.#timeout_ms,
      expire,
      next: undefined,
      previous: this.#last,
    }

    if (this.#last) this.#last.next = pending
    else this.#first = pending

    this.#last = pending

    if (this.#timer === undefined && !this.#firing) this.#timer = setTimeout(this.#fire, this.#timeout_ms)

    return pending
  }

  remove (pending: Pending): void {
    const { next, previous } = pending

    if (!previous && this.#first !== pending) return

    if (previous) previous.next = next
    else this.#first = next

    if (next) next.previous = previous
    else this.#last = previous

    pending.next = undefined
    pending.previous = undefined

    if (!this.#first && this.#timer !== undefined) {
      clearTimeout(this.#timer)
      this.#timer = undefined
    }
  }

  readonly #fire = (): void => {
    const now = performance.now()

    this.#firing = true

    try {
      for (let due = this.#first; due && due.at_ms <= now; due = this.#first) {
        this.remove(due)
        due.expire()
      }
    }
    finally {
      this.#firing = false

      if (this.#first) this.#timer = setTimeout(this.#fire, this.#first.at_ms - now)
    }
  }

}

const buildTimeout = (args: TimeoutArgs): Wrap => {
  const { timeout_ms } = args || {}

  if (typeof timeout_ms !== 'number' || !(timeout_ms > 0)) {
    throw new TypeFailure({ message: `${ DECORATOR } takes a positive timeout_ms` })
  }

  const foundationScope = scopeOf(DECORATOR, args.scope)

  return (method, scope) => {
    const deadlines = new Deadlines(timeout_ms)

    return call => new Promise((resolve, reject) => {
      const { signal } = call.context

      if (signal?.aborted) {
        reject(canceledBy(signal))

        return
      }

      const controller = new AbortController()

      const settle = (): void => {
        deadlines.remove(pending)
        signal?.removeEventListener('abort', cancel)
      }
      const cancel = (): void => {
        settle()
        controller.abort(signal?.reason)
        reject(canceledBy(signal as AbortSignal))
      }
      const pending = deadlines.add(() => {
        const issue = new OperationTimedOutIssue({
          message: `${ scope.name } did not settle within ${ timeout_ms } ms`,
        })

        settle()
        recordEvent(foundationScope, {
          decorator: DECORATOR,
          function: scope.functionOf(call.self),
          name: 'timeout',
          scope: foundationScope.name,
          timeout_ms,
        })
        controller.abort(issue)
        reject(issue)
      })

      signal?.addEventListener('abort', cancel, { once: true })

      let result: unknown

      try {
        result = method({
          ...call,
          context: {
            ...call.context,
            signal: controller.signal,
          },
        })
      }
      catch (e: unknown) {
        settle()
        reject(e)

        return
      }

      Promise
        .resolve(result)
        .then(
          value => {
            settle()
            resolve(value)
          },
          (e: unknown) => {
            settle()
            reject(e)
          },
        )
    })
  }
}

/**
 * @description Rejects a call that has not settled within `timeout_ms` with `OperationTimedOutIssue`. The
 * decorators below stop on the timeout as on a cancel: a `Retry` makes no further attempt, a `Throttle` or
 * `Concurrency` call leaves its queue, a waiter on a shared run stops waiting. A method whose arguments hold an `AbortSignal` gets one
 * that also aborts at the timeout, so its own work can stop; any other method keeps running and its result is
 * dropped. The caller's own abort still rejects with `OperationCanceledIssue`. A timeout is not a cancel: `Retry`
 * retries it and `TryCatch` reports it. Above `Retry`, `timeout_ms` limits the whole call, retries included; below
 * it, each attempt. `timeout_ms` must be positive, else `TypeFailure`.
 *
 * @example
 *
 * ```ts
 * class Api {
 *
 *   @Method.Timeout({ timeout_ms: 10_000 })
 *   @Method.Retry({ count: 3 })
 *   @Method.Timeout({ timeout_ms: 2_000 })
 *   async fetch (id: string, signal?: AbortSignal): Promise<Data> { … }
 *
 * }
 * ```
 */
export function Timeout (args: TimeoutArgs): TypedMethodDecorator<AsyncMethod> {
  return decorate(buildTimeout(args))
}

/**
 * @description The function form of `Method.Timeout`: `Fn.Timeout(args)(fn)` returns a wrapper of `fn`'s
 * type.
 */
export function TimeoutFn (args: TimeoutArgs): FnDecorator<AsyncMethod> {
  return decorateFn(buildTimeout(args))
}
