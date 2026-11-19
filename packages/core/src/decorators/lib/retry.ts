import { TypeFailure } from '../../exceptions'
import { scopeOf } from '../../lifecycle/lib/scope'
import { isCanceled } from '../../operators/lib/caught'
import { Checkbox } from '../../types'

import { abortableSleep, checkSignal } from './abort'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  AsyncMethod,
  ErrorClass,
  FnDecorator,
  RetryArgs,
  RetryFilter,
  TypedMethodDecorator,
} from './method.types'
import { recordEvent } from './telemetry'

const DECORATOR = 'Method.Retry'

const isOneOf = (classes: readonly ErrorClass[], e: unknown): boolean => classes.some(Class => e instanceof Class)

const buildRetry = (args?: Checkbox<RetryArgs> & RetryFilter): Wrap => {
  const {
    count = 3,
    delay_ms = 1_000,
    exponential = false,
    if: predicate,
    max_delay_ms,
    where,
    where_not,
  } = args || {}

  const foundationScope = scopeOf(DECORATOR, args?.scope)

  if ([where, where_not, predicate].filter(filter => filter !== undefined).length > 1) {
    throw new TypeFailure({ message: `${ DECORATOR } takes one of where, where_not and if` })
  }

  const retries = Math.abs(count)
  const base = Math.abs(delay_ms)
  const cap = max_delay_ms === undefined ? Infinity : Math.abs(max_delay_ms)

  const isRetried = (e: unknown): boolean => {
    if (isCanceled(e)) return false
    if (where?.length) return isOneOf(where, e)
    if (where_not?.length) return !isOneOf(where_not, e)
    if (predicate) return predicate(e)

    return true
  }

  const delayOf = (retry: number): number => {
    if (!exponential) return base

    const growth = 2 ** retry

    return Math.round(Math.random() * Math.min(base * growth, cap))
  }

  return (method, scope) => async call => {
    const { signal } = call.context

    checkSignal(signal)

    for (let retry = 0; ; retry++) {
      try {
        return await method(call)
      }
      catch (e: unknown) {
        checkSignal(signal)

        if (retry >= retries || !isRetried(e)) throw e

        recordEvent(foundationScope, {
          attempt: retry + 2,
          decorator: DECORATOR,
          error: e,
          function: scope.functionOf(call.self),
          name: 'retry',
          scope: foundationScope.name,
        })

        await abortableSleep(delayOf(retry), signal)
      }
    }
  }
}

/**
 * @description Calls the method again after a failure, up to `count` retries (`count + 1` attempts), waiting
 * `delay_ms` between attempts, and rethrows the last error. With `exponential`, the wait doubles on each retry
 * with full jitter, capped by `max_delay_ms`. `where` retries only errors of the listed classes, `where_not`
 * all but them; `if` the errors the predicate accepts. At most one filter is set. A cancel
 * (`OperationCanceledIssue`) is never retried.
 *
 * @example
 *
 * ```ts
 * class Api {
 *
 *   @Method.Retry({
 *     count: 3,
 *     delay_ms: 500,
 *     where_not: [Http404NotFoundFailure],
 *   })
 *   async fetch (): Promise<Data> { … }
 *
 * }
 * ```
 */
export function Retry (args?: Checkbox<RetryArgs> & RetryFilter): TypedMethodDecorator<AsyncMethod> {
  return decorate(buildRetry(args))
}

/**
 * @description The function form of `Method.Retry`: `Fn.Retry(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function RetryFn (args?: Checkbox<RetryArgs> & RetryFilter): FnDecorator<AsyncMethod> {
  return decorateFn(buildRetry(args))
}
