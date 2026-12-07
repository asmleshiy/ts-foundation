import { scopeOf, TsFoundationScope } from '../../lifecycle/lib/scope'

import {
  CronExpression,
  nextMatch,
  parseCron,
  zoneOf,
} from './cron-expression'
import { schedule, Timing } from './interval'
import {
  CronArgs,
  FnDecorator,
  IntervalMethod,
  TypedMethodDecorator,
} from './method.types'
import { checkSharedKey } from './shared-lock'
import {
  Started,
  startingDecorator,
  startingFn,
} from './start'

const DECORATOR = 'Method.Cron'

/**
 * @description The longest delay `setTimeout` keeps; a longer wait is chained.
 */
const MAX_DELAY_MS = 2_147_483_647 as const

const LOCK_TTL_MS = 60_000 as const

type Checked = {
  expression: CronExpression
  foundation_scope: TsFoundationScope
  shared?: string | undefined
  zone: string
}

const checkArgs = (args: CronArgs | undefined): Checked => {
  const {
    at,
    scope,
    shared,
    tz,
  } = args || {}

  if (args && 'shared' in args) checkSharedKey(DECORATOR, shared)

  return {
    expression: parseCron(DECORATOR, at),
    foundation_scope: scopeOf(DECORATOR, scope),
    shared,
    zone: zoneOf(DECORATOR, tz),
  }
}

/**
 * @description `Cron`'s timing: each wake aims at the next match after the previous run settled, chained when it is
 * further than `setTimeout` keeps; a wake before its match (a clock set back, a chained wait) waits again; the shared
 * lock is `{ name: shared, id: <the match, ISO UTC> }` for a minute.
 */
const cronTiming = ({ expression, zone }: Checked): Timing => {
  let match: number | undefined
  let current = 0

  return {
    delay: () => {
      match ??= nextMatch({
        after: Math.max(Date.now(), current),
        expression,
        zone,
      })

      return Math.min(Math.max(match - Date.now(), 0), MAX_DELAY_MS)
    },
    due: () => {
      if (match === undefined || Date.now() < match) return false

      current = match
      match = undefined

      return true
    },
    lock: shared => ({
      key: {
        id: new Date(current).toISOString(),
        name: shared,
      },
      ttl_ms: LOCK_TTL_MS,
    }),
  }
}

const cronOf = (checked: Checked) => (started: Started): void => schedule({
  ...started,
  decorator: DECORATOR,
  event: 'cron.run',
  foundation_scope: checked.foundation_scope,
  shared: checked.shared,
  span: 'cron',
  timing: cronTiming(checked),
})

/**
 * @description Runs the method at the times of the cron expression `at` (minute, hour, day of month, month, day of
 * week), read in the time zone `tz`, the process's own when left out. Each matching wall-clock minute runs once: one
 * that a daylight-saving change skips runs at the first instant after the gap, one that occurs twice at its first
 * occurrence. Day of month and day of week, when both are restricted, match when either does. A static method runs
 * from the class's definition; an instance method from each instance's creation: on its own with standard
 * decorators, and only in a class marked `@Class.Active()` with legacy ones (`experimentalDecorators`).
 * `TsFoundation.dispose(instance)` (the class for a static method), `dispose(scope)` or `dispose()` stops it: no run
 * starts after, the signal of a run in progress aborts with `OperationCanceledIssue`, and dispose resolves once that
 * run settles.
 *
 * Runs never overlap: the next run is the first match after the previous one settles, and matches passed while it ran
 * are skipped. Nothing is stored, so runs missed while the process was down are not made up. A run calls the method,
 * as decorated below `Cron`, with an `AbortSignal` as its sole argument; a run that throws or rejects is reported to
 * the scope's logger, as `Method.TryCatch` reports, and the next run still comes. Timers are unref'd. The method
 * stays callable directly. An invalid `at`, one no date matches, or an unknown `tz` throws `TypeFailure`.
 *
 * With `shared`, a run first acquires the `LockStore` lock `{ name: shared, id: <the match> }` for a minute, renews it
 * while it runs and leaves it to expire after: the first process to take a match runs it, the others skip it. No lock
 * store set, or a failing one, skips the run and reports `TypeFailure` or `StoreFailure`.
 *
 * With a telemetry hook in its scope, each run is a span of its own, `cron <Class.method>`, starting a new trace, and
 * records a `cron.run` event with its result: `ok`, `error`, or `skipped` for a shared run another process took.
 *
 * A run that never settles holds back every later one: a `Method.Timeout` under `Cron` limits each run. On a static
 * method with `shared`, a `Method.Broadcast` under `Cron` publishes once per match, to every `BroadcastListener` of
 * the channel, or with `group` to one process of the group.
 *
 * @example
 *
 * ```ts
 * class Reports {
 *
 *   @Method.Cron({
 *     at: '0 9 * * MON-FRI',
 *     tz: 'Europe/Kyiv',
 *   })
 *   @Method.Timeout({ timeout_ms: 600_000 })
 *   async daily (signal?: AbortSignal): Promise<void> { … }
 *
 *   @Method.Cron({
 *     at: '0,15,30,45 * * * *',
 *     shared: 'reports.sweep',
 *   })
 *   static async sweep (): Promise<void> { … }
 *
 * }
 *
 * const ReportDue = Broadcast.channel<{ due_at: string }>('reports.due')
 *
 * class ReportScheduler {
 *
 *   @Method.Cron({
 *     at: '0 * * * *',
 *     shared: 'reports.due',
 *   })
 *   @Method.Broadcast({ channel: ReportDue })
 *   static async tick (): Promise<{ due_at: string }> {
 *     return { due_at: new Date().toISOString() }
 *   }
 *
 * }
 *
 * class ReportWorker {
 *
 *   @Method.BroadcastListener({
 *     channel: ReportDue,
 *     group: 'reports',
 *   })
 *   async build ({ due_at }: { due_at: string }): Promise<void> { … }
 *
 * }
 * ```
 */
export function Cron (args: CronArgs): TypedMethodDecorator<IntervalMethod> {
  return startingDecorator(cronOf(checkArgs(args)))
}

/**
 * @description The function form of `Method.Cron`: `Fn.Cron(args)(fn)` returns a wrapper of `fn`'s type and name,
 * and `fn` runs at the times of `at` until `TsFoundation.dispose(wrapper)`.
 *
 * @example
 *
 * ```ts
 * const cleanup = Fn.Cron({
 *   at: '0 3 * * *',
 *   tz: 'UTC',
 * })(async function cleanup (signal?: AbortSignal): Promise<void> { … })
 *
 * await TsFoundation.dispose(cleanup)
 * ```
 */
export function CronFn (args: CronArgs): FnDecorator<IntervalMethod> {
  return startingFn(cronOf(checkArgs(args)))
}
