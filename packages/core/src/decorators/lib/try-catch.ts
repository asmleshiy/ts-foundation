import {
  FailureInstance,
  isFailure,
  isIssue,
  Issue,
  TypeFailure,
} from '../../exceptions'
import { scopeOf, TsFoundationScope } from '../../lifecycle/lib/scope'
import { isCanceled, messageOf } from '../../operators/lib/caught'

import {
  classNameOf,
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  TryCatchArgs,
  TryCatchDecorator,
  TryCatchFnDecorator,
} from './method.types'
import { isPromiseLike } from './promise'
import { recordEvent, traceIdsOf } from './telemetry'

const DECORATOR = 'Method.TryCatch'

export const REPORTED: unique symbol = Symbol.for('@ts-foundation/core/reported')

export const RECORDED: unique symbol = Symbol.for('@ts-foundation/core/recorded')

type Holder = {
  [RECORDED]?: WeakSet<Issue>
  [REPORTED]?: WeakSet<Issue>
}

type Caught = {
  caught: unknown
  function: string
  method: string
  params: unknown[]
  self: unknown
}

type UncheckedArgs = {
  entry?: unknown
  logging?: unknown
  resolve?: unknown
}

type Report = {
  entry: object | undefined
  issue: Issue
  method: string
  scope: TsFoundationScope
  sender: string
}

const reported = (): WeakSet<Issue> => {
  const holder = globalThis as Holder

  holder[REPORTED] ??= new WeakSet()

  return holder[REPORTED]
}

const recorded = (): WeakSet<Issue> => {
  const holder = globalThis as Holder

  holder[RECORDED] ??= new WeakSet()

  return holder[RECORDED]
}

const senderOf = (self: unknown): string => classNameOf(self) ?? 'unknown'

const mergeArgs = (entry: object | undefined, args: object | undefined): object | undefined => {
  if (entry === undefined) return args
  if (args === undefined) return entry

  return {
    ...entry,
    ...args,
  }
}

/**
 * @description Reports an issue to the scope's logger, once, never for a canceled operation; a failing logger is
 * ignored.
 */
export const report = ({ entry, issue, method, scope, sender }: Report): void => {
  const { logger } = scope

  if (!logger || isCanceled(issue) || reported().has(issue)) return

  reported().add(issue)

  const failure = isFailure(issue) ? issue : undefined

  try {
    const ids = traceIdsOf(scope)

    logger.log({
      args: mergeArgs(entry, failure?.args),
      cause: issue.cause,
      code: issue.code,
      level: 'error',
      message: issue.message,
      method: failure?.method ?? method,
      name: issue.name,
      scope: scope.name,
      sender: failure?.sender ?? sender,
      span_id: ids?.span_id,
      stack: issue.stack,
      trace_id: ids?.trace_id,
    })
  }
  catch {
    // a failing logger never hides the method's own error
  }
}

/**
 * @description Records an issue as an exception event on the active span, once, never for a canceled operation.
 */
const record = (issue: Issue, fn: string, scope: TsFoundationScope): void => {
  if (isCanceled(issue) || recorded().has(issue)) return

  recorded().add(issue)
  recordEvent(scope, {
    decorator: DECORATOR,
    error: issue,
    function: fn,
    name: 'exception',
    scope: scope.name,
  })
}

const checkArgs = (args: UncheckedArgs): void => {
  const { entry, logging, resolve } = args

  if (entry !== undefined && typeof entry !== 'function') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a function as entry` })
  }

  if (resolve !== undefined && typeof resolve !== 'function') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a function as resolve` })
  }

  if (logging !== undefined && logging !== true) {
    throw new TypeFailure({ message: `${ DECORATOR } takes logging: true or no logging` })
  }
}

const buildTryCatch = <P extends unknown[] = unknown[], T = never> (args?: TryCatchArgs<P, T>): Wrap => {
  checkArgs(args || {})

  const { entry, logging, resolve } = args || {}
  const foundationScope = scopeOf(DECORATOR, args?.scope)

  const entryOf = (params: unknown[]): object | undefined => {
    try {
      return entry?.(...(params as P))
    }
    catch {
      return undefined
    }
  }

  const handle = ({ caught, function: fn, method, params, self }: Caught): unknown => {
    const sender = senderOf(self)
    const picked = entryOf(params)
    const issue = isIssue(caught)
      ? caught
      : new FailureInstance({
        args: picked,
        cause: caught,
        message: messageOf(caught),
        method,
        sender,
      })

    record(issue, fn, foundationScope)

    if (logging) {
      report({
        entry: picked,
        issue,
        method,
        scope: foundationScope,
        sender,
      })
    }

    if (resolve) return resolve(issue)

    throw issue
  }

  return (method, scope) => call => {
    const fail = (caught: unknown): unknown => handle({
      caught,
      function: scope.functionOf(call.self),
      method: scope.name,
      params: call.params,
      self: call.self,
    })

    let result: unknown

    try {
      result = method(call)
    }
    catch (e: unknown) {
      return fail(e)
    }

    if (isPromiseLike(result)) return Promise.resolve(result).catch(fail)

    return result
  }
}

/**
 * @description Catches what the method throws, or what its promise rejects with. An issue of the library is
 * kept as thrown; anything else becomes a `FailureInstance` with its message, the class and method names as
 * `sender` and `method`, `entry`'s result as `args` and the caught value as `cause`. With `logging: true`, the
 * issue is reported to the logger set with `TsFoundation.setLogger` (the console unless set, nothing for `null`; a
 * throwing logger is ignored), once across nested or stacked `TryCatch` decorators and never for a canceled
 * operation. With a telemetry hook in its scope, the issue is also recorded as an exception event on the active
 * span, once, and a report carries the span's `trace_id` and `span_id`. `entry` picks what of the arguments goes into the report and runs only on an error. With `resolve`,
 * the issue becomes the call's result (or `resolve` throws its own); without it, the issue is thrown.
 *
 * A decorator stacked above `TryCatch` sees the issue, not the original error: match the original with
 * `Retry({ if: e => isFailure(e) && e.cause instanceof VendorError })`.
 *
 * @example
 *
 * ```ts
 * class Analytics {
 *
 *   @Method.Bulk<Event>({
 *     amount: 100,
 *     shared: 'analytics.events',
 *   })
 *   @Method.TryCatch({
 *     entry: (events: Event[]) => ({ count: events.length }),
 *     logging: true,
 *   })
 *   @Method.Retry({ count: 3 })
 *   async send (events: Event[]): Promise<void> { … }
 *
 *   @Method.TryCatch({
 *     logging: true,
 *     resolve: () => undefined,
 *   })
 *   async profile (id: string): Promise<Profile | undefined> { … }
 *
 * }
 * ```
 */
export function TryCatch<P extends unknown[] = unknown[], T = never> (
  args?: TryCatchArgs<P, T>,
): TryCatchDecorator<P, T> {
  return decorate(buildTryCatch(args))
}

/**
 * @description The function form of `Method.TryCatch`: `Fn.TryCatch(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function TryCatchFn<P extends unknown[] = unknown[], T = never> (
  args?: TryCatchArgs<P, T>,
): TryCatchFnDecorator<P, T> {
  return decorateFn(buildTryCatch(args))
}
