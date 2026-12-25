import {
  isFailure,
  isIssue,
  Issue,
  IssueContext,
  IssueTransformer,
  markReported,
  RuntimeFailure,
  TypeFailure,
} from '../../exceptions'
import { scopeOf, TsFoundationScope } from '../../lifecycle/lib/scope'
import { LogLevel } from '../../lifecycle/lib/types'
import { isCanceled, messageOf } from '../../operators/lib/caught'

import {
  classNameOf,
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import { checkErrorFilter, matchesErrorFilter } from './error-filter'
import {
  TryCatchArgs,
  TryCatchDecorator,
  TryCatchFnDecorator,
  TryCatchLogging,
} from './method.types'
import { isPromiseLike } from './promise'
import { recordEvent, traceIdsOf } from './telemetry'

const DECORATOR = 'Method.TryCatch'

/**
 * @description The levels from the least severe, the order their filters are tried in: an issue is reported at the
 * first that matches it.
 */
const LEVELS = Object.freeze(['debug', 'info', 'warn', 'error'] as const satisfies readonly LogLevel[])

export const RECORDED: unique symbol = Symbol.for('@ts-foundation/core/recorded')

type Holder = {
  [RECORDED]?: WeakSet<Issue>
}

type Caught = {
  caught: unknown
  function: string
  method: string
  params: unknown[]
  self: unknown
}

type UncheckedArgs = {
  logging?: unknown
  resolve?: unknown
  transform?: unknown
}

type Report = {
  decorator: string
  function: string
  issue: Issue
  level: LogLevel
  method: string
  picked: object | undefined
  scope: TsFoundationScope
  sender: string
}

type IssueOfArgs<P extends unknown[]> = {
  caught: unknown
  context: IssueContext<P>
  transform: readonly IssueTransformer<P>[]
}

const recorded = (): WeakSet<Issue> => {
  const holder = globalThis as Holder

  holder[RECORDED] ??= new WeakSet()

  return holder[RECORDED]
}

const senderOf = (self: unknown): string => classNameOf(self) ?? 'unknown'

const mergeArgs = (picked: object | undefined, args: object | undefined): object | undefined => {
  if (picked === undefined) return args
  if (args === undefined) return picked

  return {
    ...picked,
    ...args,
  }
}

/**
 * @description Reports an issue at `level`, once, never for a canceled operation: marks it reported, records an
 * `issue.reported` event, then logs it when the scope has a logger; a failing logger is ignored.
 */
export const report = ({
  decorator,
  function: fn,
  issue,
  level,
  method,
  picked,
  scope,
  sender,
}: Report): void => {
  if (isCanceled(issue) || issue.reported) return

  markReported(issue)
  recordEvent(scope, {
    code: issue.code,
    decorator,
    error: issue.name,
    function: fn,
    level,
    name: 'issue.reported',
    scope: scope.name,
  })

  const { logger } = scope

  if (!logger) return

  const failure = isFailure(issue) ? issue : undefined

  try {
    const ids = traceIdsOf(scope)

    logger.log({
      args: mergeArgs(picked, failure?.args),
      cause: issue.cause,
      code: issue.code,
      level,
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
 * @description Records an issue as an exception event on the active span, once, never for a canceled operation. A
 * scope without a telemetry hook leaves it unmarked, for an outer `TryCatch` whose scope has one to record.
 */
const record = (issue: Issue, fn: string, scope: TsFoundationScope): void => {
  if (!scope.telemetry || isCanceled(issue) || recorded().has(issue)) return

  recorded().add(issue)
  recordEvent(scope, {
    decorator: DECORATOR,
    error: issue,
    function: fn,
    name: 'exception',
    scope: scope.name,
  })
}

/**
 * @description The issue of the first transformer that recognises `caught`, the decorator's before the scope's, each
 * handed the call's `context`; a transformer that throws, or returns anything but an issue, counts as not recognising
 * it.
 */
const transformed = <P extends unknown[]> (caught: unknown, transformers: readonly IssueTransformer<P>[], context: IssueContext<P>): Issue | undefined => {
  for (const transformer of transformers) {
    try {
      const issue = transformer(caught, context)

      if (isIssue(issue)) return issue
    }
    catch {
      // a failing transformer never hides the method's own error
    }
  }

  return undefined
}

const issueOf = <P extends unknown[]> ({ caught, context, transform }: IssueOfArgs<P>): Issue => {
  if (isIssue(caught)) return caught

  return transformed(caught, transform, context) ?? new RuntimeFailure({
    cause: caught,
    message: messageOf(caught),
    method: context.method,
    sender: context.sender,
  })
}

/**
 * @description The least severe level whose filter matches `issue`, `undefined` when none does, `error` when no level
 * is set; a filter whose `if` throws does not match.
 */
const levelOf = (logging: true | Pick<TryCatchLogging, LogLevel>, issue: Issue): LogLevel | undefined => {
  if (logging === true || LEVELS.every(level => logging[level] === undefined)) return 'error'

  return LEVELS.find(level => {
    const filter = logging[level]

    if (filter === undefined) return false
    if (filter === true) return true

    try {
      return matchesErrorFilter(filter, issue)
    }
    catch {
      return false
    }
  })
}

const checkLogging = (logging: unknown): void => {
  if (logging === undefined || logging === true) return

  if (typeof logging !== 'object' || logging === null || Array.isArray(logging)) {
    throw new TypeFailure({ message: `${ DECORATOR } takes logging: true or an object of levels` })
  }

  for (const [level, filter] of Object.entries(logging)) {
    if (level === 'args') {
      if (filter !== undefined && typeof filter !== 'function') {
        throw new TypeFailure({ message: `${ DECORATOR } takes a function as logging.args` })
      }

      continue
    }

    if (!(LEVELS as readonly string[]).includes(level)) {
      throw new TypeFailure({ message: `${ DECORATOR } takes args and levels ${ LEVELS.join(', ') } as logging` })
    }

    if (filter === undefined || filter === true) continue

    if (typeof filter !== 'object' || filter === null) {
      throw new TypeFailure({ message: `${ DECORATOR } takes true or a filter as logging.${ level }` })
    }

    checkErrorFilter(`${ DECORATOR } logging.${ level }`, filter)
  }

  checkReachable(logging)
}

/**
 * @description Throws when a level takes every issue and a more severe one is set, as that one is never reached.
 */
const checkReachable = (logging: Pick<TryCatchLogging, LogLevel>): void => {
  const set = LEVELS.filter(level => logging[level] !== undefined)
  const all = set.slice(0, -1).find(level => takesAll(logging[level]))

  if (all === undefined) return

  const above = set.slice(set.indexOf(all) + 1).map(level => `logging.${ level }`).join(', ')

  throw new TypeFailure({
    message: `${ DECORATOR } never reaches ${ above }: logging.${ all } takes every issue, levels tried from debug up`,
  })
}

const takesAll = (filter: TryCatchLogging[LogLevel]): boolean => {
  if (filter === undefined || filter === true) return filter === true

  return filter.if === undefined && filter.where === undefined && filter.where_not === undefined
}

const checkArgs = (args: UncheckedArgs): void => {
  const { logging, resolve, transform } = args

  if (resolve !== undefined && typeof resolve !== 'function') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a function as resolve` })
  }

  if (
    transform !== undefined
    && !(Array.isArray(transform) && transform.every(transformer => typeof transformer === 'function'))
  ) {
    throw new TypeFailure({ message: `${ DECORATOR } takes an array of functions as transform` })
  }

  checkLogging(logging)
}

const buildTryCatch = <P extends unknown[] = unknown[], T = never> (args?: TryCatchArgs<P, T>): Wrap => {
  checkArgs(args || {})

  const { logging, resolve, transform = [] } = args || {}
  const foundationScope = scopeOf(DECORATOR, args?.scope)
  const pick = logging === true ? undefined : logging?.args

  const pickedOf = (params: unknown[]): object | undefined => {
    try {
      return pick?.(...(params as P))
    }
    catch {
      return undefined
    }
  }

  const handle = ({ caught, function: fn, method, params, self }: Caught): unknown => {
    const sender = senderOf(self)
    const issue = issueOf({
      caught,
      context: {
        method,
        params: params as P,
        sender,
      },
      transform: [...transform, ...foundationScope.transformers],
    })

    record(issue, fn, foundationScope)

    const level = logging ? levelOf(logging, issue) : undefined

    if (level) {
      report({
        decorator: DECORATOR,
        function: fn,
        issue,
        level,
        method,
        picked: pickedOf(params),
        scope: foundationScope,
        sender,
      })
    }

    if (resolve) return resolve(issue, ...(params as P))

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
 * @description Catches what the method throws, or what its promise rejects with, and gives it the shape of the
 * library:
 *
 * - an issue of the library is kept as thrown;
 * - anything else goes through `transform`, then the scope's transformers (`TsFoundation.setTransformers`), in order,
 *   and the first issue returned wins (`Http.issueOf` gives an HTTP client's 503 as
 *   `UpstreamUnavailableFailure`); a transformer that throws counts as returning `undefined`. Each takes the error and
 *   `{ method, params, sender }`, `params` the call's arguments as `TryCatch` received them, so the issue it builds can
 *   carry the input the failure happened with; `transform` is typed by the method's arguments, the scope's by
 *   `unknown[]`;
 * - an error no transformer recognises becomes a `RuntimeFailure` with its message, the class and method names as
 *   `sender` and `method` and the caught value as `cause`.
 *
 * `logging` reports the issue to the scope's logger (the console unless set, nothing for `null`; a throwing logger is
 * ignored). One issue gives one report: `true`, or an object without a level, reports at `error`; with levels, the
 * filters are tried from `debug` up and the first that matches reports, so `{ debug: { where: [NotFoundFailure] },
 * error: true }` reports a 404 at `debug` and anything else at `error`. A level taking every issue below one that is
 * set is refused, as that one would never be reached. An issue matching no level is not reported, so the app's error
 * handler, or an outer `TryCatch`, decides. `logging.args` picks what of the arguments goes into the report, the
 * failure's own `args` winning on a shared key; it runs only on a report and never changes the issue. An issue is
 * reported once across nested or stacked `TryCatch` decorators and never for a canceled operation; once reported,
 * `issue.reported` is `true`, so a handler skips its own log line. With a telemetry hook in its scope, the issue is
 * also recorded as an exception event on the active span, once, reported or not, and a report carries the span's
 * `trace_id` and `span_id`. With `resolve`, the issue becomes the call's result (or `resolve` throws its own); it takes
 * the issue, then the call's arguments, so a fallback or a failure of the caller's can use them. Without it, the issue
 * is thrown.
 *
 * TypeScript infers the arguments' type from `logging.args`, `resolve` and `transform`, not from the method. When they
 * take different arguments, it can settle on the shorter list, whatever the order they are written in, and reject the
 * longer one: `logging.args: ({ ip }: LoginArgs) => …` beside `resolve: (e, args: LoginArgs, device: string) => …`
 * fails on `resolve`. Let each take every argument (`({ ip }: LoginArgs, _device: string) => …`), or name them:
 * `TryCatch<[LoginArgs, string], Session>({ … })`.
 *
 * The logging filters, `resolve` and a decorator stacked above `TryCatch` see the issue, not the original error: match
 * an error no transformer recognises with `if: e => isFailure(e) && e.cause instanceof VendorError`. A `Retry` matching
 * the precise failures stacks above a `TryCatch` that transforms; reporting from that low would log each failed
 * attempt, so a `TryCatch` with `logging` goes above `Retry`.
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
 *     logging: {
 *       args: (events: Event[]) => ({ count: events.length }),
 *     },
 *   })
 *   @Method.Retry({ count: 3 })
 *   async send (events: Event[]): Promise<void> { … }
 *
 *   @Method.TryCatch({
 *     logging: {
 *       args: (id: string) => ({ id }),
 *       debug: { where: [NotFoundFailure] },
 *       error: true,
 *     },
 *   })
 *   @Method.Retry({ where: [ConnectionFailure, UpstreamUnavailableFailure] })
 *   @Method.TryCatch({ transform: [Http.issueOf] })
 *   async profile (id: string): Promise<Profile> { … }
 *
 *   @Method.TryCatch({
 *     logging: true,
 *     resolve: () => undefined,
 *   })
 *   async avatar (id: string): Promise<Avatar | undefined> { … }
 *
 *   @Method.TryCatch({
 *     resolve: (e, id: string) => {
 *       if (e instanceof NotFoundFailure) return Settings.defaults(id)
 *
 *       throw new UpstreamFailure({ args: { id }, cause: e })
 *     },
 *   })
 *   async settings (id: string): Promise<Settings> { … }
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
