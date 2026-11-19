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

const buildTimeout = (args: TimeoutArgs): Wrap => {
  const { timeout_ms } = args || {}

  if (typeof timeout_ms !== 'number' || !(timeout_ms > 0)) {
    throw new TypeFailure({ message: `${ DECORATOR } takes a positive timeout_ms` })
  }

  const foundationScope = scopeOf(DECORATOR, args.scope)

  return (method, scope) => call => new Promise((resolve, reject) => {
    const { signal } = call.context

    if (signal?.aborted) {
      reject(canceledBy(signal))

      return
    }

    const deadline = new AbortController()
    const combined = signal ? AbortSignal.any([signal, deadline.signal]) : deadline.signal

    const abort = (): void => {
      stop()
      reject(deadline.signal.aborted || !signal ? deadline.signal.reason : canceledBy(signal))
    }
    const stop = (): void => clearTimeout(timer)
    const timer = setTimeout(() => {
      recordEvent(foundationScope, {
        decorator: DECORATOR,
        function: scope.functionOf(call.self),
        name: 'timeout',
        scope: foundationScope.name,
        timeout_ms,
      })
      deadline.abort(new OperationTimedOutIssue({
        message: `${ scope.name } did not settle within ${ timeout_ms } ms`,
      }))
    }, timeout_ms)

    combined.addEventListener('abort', abort, { once: true })

    let result: unknown

    try {
      result = method({
        ...call,
        context: {
          ...call.context,
          signal: combined,
        },
      })
    }
    catch (e: unknown) {
      stop()
      reject(e)

      return
    }

    Promise
      .resolve(result)
      .then(
        value => {
          stop()
          resolve(value)
        },
        (e: unknown) => {
          stop()
          reject(e)
        },
      )
  })
}

/**
 * @description Rejects a call that has not settled within `timeout_ms` with `OperationTimedOutIssue`. The
 * decorators below stop on the timeout as on a cancel: a `Retry` makes no further attempt, a `Throttle` call
 * leaves its queue, a waiter on a shared run stops waiting. A method whose arguments hold an `AbortSignal` gets one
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
