import { scopeOf } from '../../lifecycle/lib/scope'
import { isCanceled } from '../../operators/lib/caught'
import { Checkbox } from '../../types'

import { abortableSleep, checkSignal } from './abort'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import { checkErrorFilter, matchesErrorFilter } from './error-filter'
import {
  AsyncMethod,
  ErrorFilter,
  FnDecorator,
  RetryArgs,
  TypedMethodDecorator,
} from './method.types'
import { recordEvent } from './telemetry'

const DECORATOR = 'Method.Retry'

const buildRetry = (args?: Checkbox<RetryArgs> & ErrorFilter): Wrap => {
  const {
    count = 3,
    delay_ms = 1_000,
    exponential = false,
    max_delay_ms,
  } = args || {}

  const foundationScope = scopeOf(DECORATOR, args?.scope)

  checkErrorFilter(DECORATOR, args || {})

  const retries = Math.abs(count)
  const base = Math.abs(delay_ms)
  const cap = max_delay_ms === undefined ? Infinity : Math.abs(max_delay_ms)

  const isRetried = (e: unknown): boolean => !isCanceled(e) && matchesErrorFilter(args || {}, e)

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
 * (`OperationCanceledIssue`) is never retried. Stacked above `Method.TryCatch`, the filter sees the issue `TryCatch`
 * throws: the precise failure its transformers give (`UpstreamUnavailableFailure` for an HTTP client's 503 with
 * `Http.issueOf`), else a `FailureInstance` whose `cause` is the original error.
 *
 * @example
 *
 * ```ts
 * class Api {
 *
 *   @Method.Retry({
 *     count: 3,
 *     delay_ms: 500,
 *     where: [ConnectionFailure, UpstreamTimeoutFailure, UpstreamUnavailableFailure],
 *   })
 *   async fetch (): Promise<Data> { … }
 *
 * }
 * ```
 */
export function Retry (args?: Checkbox<RetryArgs> & ErrorFilter): TypedMethodDecorator<AsyncMethod> {
  return decorate(buildRetry(args))
}

/**
 * @description The function form of `Method.Retry`: `Fn.Retry(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function RetryFn (args?: Checkbox<RetryArgs> & ErrorFilter): FnDecorator<AsyncMethod> {
  return decorateFn(buildRetry(args))
}
