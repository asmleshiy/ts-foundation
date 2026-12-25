import {
  isIssue,
  StoreFailure,
  TypeFailure,
} from '../../exceptions'
import { scopeOf, storeOf, TsFoundationScope } from '../../lifecycle/lib/scope'
import { messageOf } from '../../operators/lib/caught'
import { CacheStore } from '../../stores'

import {
  CronExpression,
  nextMatch,
  parseCron,
  zoneOf,
} from './cron-expression'
import {
  schedule,
  Timing,
  TimingHooks,
} from './interval'
import {
  CronArgs,
  CronSchedule,
  FnDecorator,
  IntervalMethod,
  TypedMethodDecorator,
} from './method.types'
import { checkSharedKey, lockStoreOf } from './shared-lock'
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

/**
 * @description How often a function `at` is read again while waiting, or while it pauses the method.
 */
const READ_MS = 60_000 as const

/**
 * @description The `CacheStore` id, under the `shared` key, of the last match taken.
 */
const RECORD_ID = 'cron.last'

/**
 * @description A schedule as read: its expressions, each with its text, and the zone they are read in.
 */
type CronTimeline = {
  entries: Array<{
    at: string
    expression: CronExpression
  }>
  key: string
  zone: string
}

type Match = {
  at: string
  caught_up: boolean
  instant: number
}

type Checked = {
  catch_up_ms?: number | undefined
  dynamic: boolean
  foundation_scope: TsFoundationScope
  read: () => CronTimeline
  shared?: string | undefined
}

const isSchedule = (value: unknown): value is CronSchedule =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && 'at' in value

/**
 * @description The timeline of `at` in `tz`: one expression or a list, duplicates dropped; an empty list only when
 * `empty` allows it (a function's, pausing the method). Throws `TypeFailure` for anything else.
 */
const timelineOf = (at: unknown, tz: unknown, empty: boolean): CronTimeline => {
  const texts = typeof at === 'string' ? [at] : at
  const zone = zoneOf(DECORATOR, tz)

  if (!Array.isArray(texts)) {
    throw new TypeFailure({ message: `${ DECORATOR } takes a five-field cron expression, or a list of them, as at` })
  }

  const unique = [...new Set<unknown>(texts)]

  if (unique.length === 0 && !empty) {
    throw new TypeFailure({ message: `${ DECORATOR } takes at least one cron expression as at` })
  }

  const entries = unique.map(text => ({
    at: String(text),
    expression: parseCron(DECORATOR, text),
  }))

  return {
    entries,
    key: `${ zone } ${ entries.map(({ at: text }) => text).join('|') }`,
    zone,
  }
}

const checkArgs = (args: CronArgs | undefined): Checked => {
  const {
    at,
    catch_up_ms,
    scope,
    shared,
    tz,
  } = args || {}

  if (args && 'shared' in args) checkSharedKey(DECORATOR, shared)

  if (catch_up_ms !== undefined) {
    if (typeof catch_up_ms !== 'number' || !Number.isFinite(catch_up_ms) || catch_up_ms <= 0) {
      throw new TypeFailure({ message: `${ DECORATOR } takes a positive catch_up_ms` })
    }

    if (shared === undefined) throw new TypeFailure({ message: `${ DECORATOR } takes catch_up_ms with shared only` })
  }

  const foundationScope = scopeOf(DECORATOR, scope)

  if (typeof at !== 'function') {
    const timeline = timelineOf(at, tz, false)

    return {
      catch_up_ms,
      dynamic: false,
      foundation_scope: foundationScope,
      read: () => timeline,
      shared,
    }
  }

  zoneOf(DECORATOR, tz)

  return {
    catch_up_ms,
    dynamic: true,
    foundation_scope: foundationScope,
    read: () => {
      const value: unknown = at()

      return isSchedule(value) ? timelineOf(value.at, value.tz ?? tz, true) : timelineOf(value, tz, true)
    },
    shared,
  }
}

const earliest = (timeline: CronTimeline, after: number): Omit<Match, 'caught_up'> | undefined => {
  let found: Omit<Match, 'caught_up'> | undefined

  for (const { at, expression } of timeline.entries) {
    const instant = nextMatch({
      after,
      expression,
      zone: timeline.zone,
    })

    if (!found || instant < found.instant) {
      found = {
        at,
        instant,
      }
    }
  }

  return found
}

/**
 * @description `Cron`'s timing. Each wake aims at the next match of the timeline after the previous run settled,
 * chained when it is further than `setTimeout` keeps; a wake before its match (a clock set back, a chained wait)
 * waits again. A function `at` is first read on the next timer tick, after the code defining the method has run,
 * then before each wait and at least every minute while waiting: a changed timeline
 * aims anew, an invalid value is reported once and the last valid timeline kept, an empty one pauses. With
 * `catch_up_ms`, the next match counts from the last match any process took, read from the `CacheStore`: the latest
 * one passed within the window runs at once, an older gap is recorded once as `missed` by the process taking the
 * first missed match's lock. The shared lock is `{ name: shared, id: <the match, ISO UTC> }` for a minute; with
 * `catch_up_ms` the match is recorded once that lock is held.
 */
const cronTiming = (checked: Checked, { missed, report }: TimingHooks): Timing => {
  const {
    catch_up_ms: catchUpMs,
    dynamic,
    foundation_scope: foundationScope,
    read,
    shared,
  } = checked

  let timeline: CronTimeline | undefined
  let match: Match | undefined
  let taken: Match | undefined
  let current = 0
  let invalid: string | undefined
  let storeFailing = false
  let deferred = dynamic

  const resolve = (): CronTimeline | undefined => {
    try {
      timeline = read()
      invalid = undefined
    }
    catch (caught: unknown) {
      const message = messageOf(caught)

      if (message !== invalid) {
        invalid = message
        report(isIssue(caught)
          ? caught
          : new TypeFailure({
            cause: caught,
            message: `${ DECORATOR } read an invalid at: ${ message }`,
          }))
      }
    }

    return timeline
  }

  const storeIssue = (cause: unknown): StoreFailure => new StoreFailure({
    cause,
    message: `${ DECORATOR }({ shared: '${ shared }' }): the store failed`,
    sender: DECORATOR,
  })

  const cacheOf = (): CacheStore | undefined => {
    const cache = storeOf('cache', foundationScope)

    if (cache) return cache

    if (!storeFailing) {
      storeFailing = true
      const where = `the scope '${ foundationScope.name }'`

      report(new TypeFailure({
        message: `${ DECORATOR }({ shared: '${ shared }' }) needs a cache store for catch_up_ms: set one on ${ where }`,
      }))
    }

    return undefined
  }

  const readRecord = async (): Promise<number | undefined> => {
    const cache = cacheOf()

    if (!cache || shared === undefined) return undefined

    try {
      const { value } = await cache.get({
        key: {
          id: RECORD_ID,
          name: shared,
        },
      })

      storeFailing = false

      const instant = value === undefined ? Number.NaN : Date.parse(value)

      return Number.isNaN(instant) ? undefined : instant
    }
    catch (cause: unknown) {
      if (!storeFailing) {
        storeFailing = true
        report(storeIssue(cause))
      }

      return undefined
    }
  }

  const writeRecord = async (instant: number): Promise<void> => {
    const cache = cacheOf()

    if (!cache || shared === undefined) return

    try {
      await cache.set({
        key: {
          id: RECORD_ID,
          name: shared,
        },
        value: new Date(instant).toISOString(),
      })
    }
    catch (cause: unknown) {
      report(storeIssue(cause))
    }
  }

  /**
   * @description Records the gap once across processes: the process taking the lock of its first missed match
   * records `missed` and moves the record past the window, so no process looks at the gap again.
   */
  const settleMissed = async (first: Omit<Match, 'caught_up'>, until: number): Promise<void> => {
    if (shared === undefined) return

    try {
      const token = await lockStoreOf(DECORATOR, shared, foundationScope).acquire({
        key: {
          id: new Date(first.instant).toISOString(),
          name: shared,
        },
        ttl_ms: LOCK_TTL_MS,
      })

      if (token === undefined) return
    }
    catch (caught: unknown) {
      report(isIssue(caught) ? caught : storeIssue(caught))

      return
    }

    await writeRecord(until)
    missed({ at: first.at })
  }

  const wait = (aimed: Match): number => {
    const delay_ms = Math.min(Math.max(aimed.instant - Date.now(), 0), MAX_DELAY_MS)

    return dynamic ? Math.min(delay_ms, READ_MS) : delay_ms
  }

  const aimFrom = (found: CronTimeline): Match | undefined => {
    const next = earliest(found, Math.max(Date.now(), current))

    return next && {
      ...next,
      caught_up: false,
    }
  }

  const aimWithCatchUp = async (found: CronTimeline, window: number): Promise<Match | undefined> => {
    const recorded = await readRecord()
    const from = Math.max(recorded ?? 0, current)

    if (from === 0) return aimFrom(found)

    const first = earliest(found, from)
    const now = Date.now()

    if (!first || first.instant > now) return aimFrom(found)

    // The latest match passed within the window: look back from now, doubling the span, then step forward.
    const lower = Math.max(from, now - window - 1)
    let back = READ_MS
    let candidate = earliest(found, Math.max(lower, now - back))

    while ((!candidate || candidate.instant > now) && now - back > lower) {
      back *= 2
      candidate = earliest(found, Math.max(lower, now - back))
    }

    let latest: Omit<Match, 'caught_up'> | undefined

    while (candidate && candidate.instant <= now) {
      latest = candidate
      candidate = earliest(found, candidate.instant)
    }

    if (latest) {
      return {
        ...latest,
        caught_up: true,
      }
    }

    current = Math.max(current, now - window)
    await settleMissed(first, now - window)

    return aimFrom(found)
  }

  const aim = (found: CronTimeline): Match | undefined | Promise<Match | undefined> =>
    catchUpMs === undefined ? aimFrom(found) : aimWithCatchUp(found, catchUpMs)

  return {
    delay: () => {
      if (deferred) {
        deferred = false

        return 0
      }

      const before = timeline?.key
      const found = !match || dynamic ? resolve() : timeline

      if (match && found?.key === before) return wait(match)

      match = undefined

      if (!found || found.entries.length === 0) return READ_MS

      const aimed = aim(found)

      if (!(aimed instanceof Promise)) {
        match = aimed

        return match ? wait(match) : READ_MS
      }

      return aimed.then(next => {
        match = next

        return match ? wait(match) : READ_MS
      })
    },
    details: () => ({
      at: taken?.at ?? '',
      ...taken?.caught_up ? { caught_up: true } : {},
    }),
    due: () => {
      if (match === undefined || Date.now() < match.instant) return false

      current = match.instant
      taken = match
      match = undefined

      return true
    },
    lock: key => ({
      key: {
        id: new Date(current).toISOString(),
        name: key,
      },
      ttl_ms: LOCK_TTL_MS,
    }),
    ...catchUpMs === undefined ? {} : { taken: async () => writeRecord(current) },
  }
}

const cronOf = (checked: Checked) => (started: Started): void => schedule({
  ...started,
  decorator: DECORATOR,
  event: 'cron.run',
  foundation_scope: checked.foundation_scope,
  shared: checked.shared,
  span: 'cron',
  timing: hooks => cronTiming(checked, hooks),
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
 * `at` may be a list, one timeline running at the earliest match of any, a moment two share once; or a function
 * returning an expression, a list, or `{ at, tz }` with one zone for the whole list, read once the code defining the
 * method has run, before each wait and at least once a minute while waiting: a schedule from config or a flag changes
 * without a restart. A function's invalid value, or one that throws, is reported once as `TypeFailure` and the last
 * valid schedule kept; an empty list pauses the method until it returns expressions again.
 *
 * Runs never overlap: the next run is the first match after the previous one settles, and matches passed while it ran
 * are skipped. Without `catch_up_ms`, nothing is stored, so runs missed while the process was down are not made up.
 * A run calls the method,
 * as decorated below `Cron`, with an `AbortSignal` as its sole argument; a run that throws or rejects is reported to
 * the scope's logger, as `Method.TryCatch` reports, and the next run still comes. Timers are unref'd. The method
 * stays callable directly. An invalid `at`, one no date matches, or an unknown `tz` throws `TypeFailure`.
 *
 * With `shared`, a run first acquires the `LockStore` lock `{ name: shared, id: <the match> }` for a minute, renews it
 * while it runs and leaves it to expire after: the first process to take a match runs it, the others skip it. No lock
 * store set, or a failing one, skips the run and reports `TypeFailure` or `StoreFailure`.
 *
 * With `catch_up_ms` (it takes `shared`), the match whose lock a run takes is recorded, before the method runs, in the
 * scope's `CacheStore` under `{ name: shared, id: 'cron.last' }`, with no expiry; a failed run counts as taken. At the
 * start and after each run, the next match counts from that record: when matches have passed since, the latest runs
 * once, at once, if it is within `catch_up_ms` of now; otherwise they are recorded once, across processes, as a
 * `missed` run and the method waits for the next match. A window longer than the gap between matches always catches
 * up, still once; a window under half the gap keeps a caught-up run from landing just before the next match. No
 * record (the first start, or a renamed `shared`) catches nothing up. No cache store, or a failing one, is reported
 * as `TypeFailure` or `StoreFailure` and the method runs as without `catch_up_ms`. Processes' clocks should agree
 * within the window.
 *
 * With a telemetry hook in its scope, each run is a span of its own, `cron <Class.method>`, starting a new trace, and
 * records a `cron.run` event with its result: `ok`, `error`, `skipped` for a shared run another process took, or
 * `missed` for matches older than `catch_up_ms`; with `at`, the expression that matched, and `caught_up: true` on a
 * run made up for a missed match.
 *
 * A run that never settles holds back every later one: a `Method.Timeout` under `Cron` limits each run. A
 * `Method.Filter` under `Cron` skips runs, on holidays say; a `Method.Delay` with a range under it spreads jobs that
 * share a time. On a static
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
 *   @Method.Cron({
 *     at: '0 3 * * *',
 *     catch_up_ms: 6 * 3_600_000,
 *     shared: 'reports.nightly',
 *   })
 *   static async nightly (): Promise<void> { … }
 *
 *   @Method.Cron({ at: () => config.reports.at })
 *   static async digest (): Promise<void> { … }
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
