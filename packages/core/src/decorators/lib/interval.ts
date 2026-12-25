import {
  isIssue,
  Issue,
  OperationCanceledIssue,
  RuntimeFailure,
  TypeFailure,
} from '../../exceptions'
import { registerDisposer } from '../../lifecycle/lib/registry'
import { scopeOf, TsFoundationScope } from '../../lifecycle/lib/scope'
import { TelemetryEvent } from '../../lifecycle/lib/types'
import { isCanceled, messageOf } from '../../operators/lib/caught'
import { Combine } from '../../types'

import { classNameOf, qualifiedName } from './decorate'
import {
  FnDecorator,
  IntervalArgs,
  IntervalMethod,
  TypedMethodDecorator,
} from './method.types'
import {
  SharedLock,
  sharedRun,
  unref,
} from './shared-interval'
import { checkSharedKey } from './shared-lock'
import {
  Started,
  startingDecorator,
  startingFn,
} from './start'
import { recordEvent, traced } from './telemetry'
import { report } from './try-catch'

const DECORATOR = 'Method.Interval'

/**
 * @description What a `cron.run` event adds about its run: the expression that matched, and whether the run makes up
 * for a missed match.
 */
export type RunDetails = {
  at: string
  caught_up?: boolean
}

/**
 * @description What a timing may do besides timing: report an issue as a failed run is reported, and record a match
 * it let pass unrun.
 */
export type TimingHooks = {
  missed: (details: RunDetails) => void
  report: (issue: Issue) => void
}

/**
 * @description When a scheduled method runs, one per started owner: `delay` gives the time to the next wake, read
 * at the start and after each wake, at once or once a store answers; `due` whether a wake runs the method or waits
 * again; `lock` the shared lock of the run `due` let start; `taken`, called once that lock is held and before the run;
 * `details` what the run's event adds.
 */
export type Timing = {
  delay: () => number | Promise<number>
  details?: () => RunDetails
  due: () => boolean
  lock: (shared: string) => SharedLock
  taken?: () => Promise<void>
}

type Checked = {
  every_ms: number
  foundation_scope: TsFoundationScope
  immediate: boolean
  shared?: string | undefined
}

type Schedule = Combine<
  & Started
  & {
    decorator: string
    event: 'cron.run' | 'interval.run'
    foundation_scope: TsFoundationScope
    shared?: string | undefined
    span: string
    timing: (hooks: TimingHooks) => Timing
  }
>

type Timer = ReturnType<typeof setTimeout>

/**
 * @description How long a schedule waits before asking its timing again after the timing failed.
 */
const RETRY_MS = 60_000 as const

const checkArgs = (args: IntervalArgs | undefined): Checked => {
  const {
    every_ms,
    immediate = false,
    scope,
    shared,
  } = args || {}

  if (typeof every_ms !== 'number' || !(every_ms > 0)) {
    throw new TypeFailure({ message: `${ DECORATOR } takes a positive every_ms` })
  }

  if (typeof immediate !== 'boolean') {
    throw new TypeFailure({ message: `${ DECORATOR } takes immediate as a boolean` })
  }

  if (args && 'shared' in args) checkSharedKey(DECORATOR, shared)

  return {
    every_ms,
    foundation_scope: scopeOf(DECORATOR, scope),
    immediate,
    shared,
  }
}

/**
 * @description `Interval`'s timing: the first wake after `every_ms`, or at once with `immediate`, each next one
 * `every_ms` after the previous run settles; every wake runs; the shared lock `{ name: shared }` for `every_ms`.
 */
const intervalTiming = ({ every_ms, immediate }: Checked): Timing => {
  let first = true

  return {
    delay: () => {
      const delay_ms = first && immediate ? 0 : every_ms

      first = false

      return delay_ms
    },
    due: () => true,
    lock: shared => ({
      key: { name: shared },
      ttl_ms: every_ms,
    }),
  }
}

/**
 * @description Runs `method` at the wakes `timing` gives, the next one counted after the previous run settles, until
 * `TsFoundation.dispose(owner)`.
 */
export const schedule = ({
  decorator,
  event,
  foundation_scope: foundationScope,
  method,
  owner,
  self,
  shared,
  span,
  timing: timingOf,
}: Schedule): void => {
  const controller = new AbortController()
  const sender = classNameOf(self) ?? 'unknown'
  const fn = qualifiedName(self, method.name)
  const invoke = async (): Promise<unknown> => method.call(self, controller.signal)

  let stopped = false
  let timer: Timer | undefined
  let running: Promise<void> | undefined

  const record = (result: 'error' | 'missed' | 'ok' | 'skipped', details?: RunDetails): void => recordEvent(
    foundationScope,
    {
      decorator,
      function: fn,
      name: event,
      result,
      scope: foundationScope.name,
      ...details,
    } as TelemetryEvent,
  )

  const reportIssue = (caught: unknown): void => report({
    decorator,
    function: fn,
    picked: undefined,
    issue: isIssue(caught)
      ? caught
      : new RuntimeFailure({
        cause: caught,
        message: messageOf(caught),
        method: method.name,
        sender,
      }),
    level: 'error',
    method: method.name,
    scope: foundationScope,
    sender,
  })

  const timing = timingOf({
    missed: details => record('missed', details),
    report: reportIssue,
  })

  const sharedAttempt = (key: string): () => Promise<boolean> => {
    const take = sharedRun({
      decorator,
      foundation_scope: foundationScope,
      method: method.name,
      run: async () => {
        await timing.taken?.()

        return invoke()
      },
      shared: key,
    })

    return async () => take(timing.lock(key))
  }
  const attempt = shared === undefined
    ? async (): Promise<boolean> => {
      await invoke()

      return true
    }
    : sharedAttempt(shared)

  const execute = async (): Promise<void> => {
    const details = timing.details?.()

    try {
      record(await attempt() ? 'ok' : 'skipped', details)
    }
    catch (caught: unknown) {
      if (!isCanceled(caught)) record('error', details)

      throw caught
    }
  }

  const run = async (): Promise<void> => {
    const { telemetry } = foundationScope

    try {
      await (telemetry
        ? traced(telemetry, {
          attributes: {},
          function: fn,
          name: `${ span } ${ fn }`,
          root: true,
          scope: foundationScope.name,
        }, execute)
        : execute())
    }
    catch (caught: unknown) {
      reportIssue(caught)
    }
  }

  const arm = (delay_ms: number): void => {
    if (stopped) return

    timer = setTimeout(tick, delay_ms)
    unref(timer)
  }

  const next = (): void => {
    const delay = timing.delay()

    if (typeof delay === 'number') {
      arm(delay)

      return
    }

    void delay.then(arm, (caught: unknown) => {
      reportIssue(caught)
      arm(RETRY_MS)
    })
  }

  function tick (): void {
    timer = undefined

    if (!timing.due()) {
      next()

      return
    }

    running = run().finally(() => {
      running = undefined

      if (!stopped) next()
    })
  }

  next()

  registerDisposer(owner, async () => {
    stopped = true
    clearTimeout(timer)
    controller.abort(new OperationCanceledIssue())
    await running
  }, foundationScope)
}

const intervalOf = (checked: Checked) => (started: Started): void => schedule({
  ...started,
  decorator: DECORATOR,
  event: 'interval.run',
  foundation_scope: checked.foundation_scope,
  shared: checked.shared,
  span: 'interval',
  timing: () => intervalTiming(checked),
})

/**
 * @description Runs the method every `every_ms`, `every_ms` after the previous run settles, so runs never overlap;
 * the first run comes after `every_ms`, or at once with `immediate: true`. A static method runs from the class's
 * definition; an instance method from each instance's creation: on its own with standard decorators, and only in a
 * class marked `@Class.Active()` with legacy ones (`experimentalDecorators`). `TsFoundation.dispose(instance)` (the
 * class for a static method), `dispose(scope)` or `dispose()` stops it: no run starts after, the signal of a run in
 * progress aborts with `OperationCanceledIssue`, and dispose resolves once that run settles.
 *
 * A run calls the method, as decorated below `Interval`, with an `AbortSignal` as its sole argument, so a
 * `Method.Timeout` under it limits each run. A run that throws or rejects is reported to the scope's logger, as
 * `Method.TryCatch` reports, and the next run still comes. Timers are unref'd: a pending run does not keep the
 * process alive. The method stays callable directly. `every_ms` must be positive, else `TypeFailure`.
 *
 * With `shared`, a run first acquires the `LockStore` lock `{ name: shared }` for `every_ms`, renews it while it runs
 * and leaves it to expire after: the process holding it runs, every other process skips that run, so the method runs
 * about once per `every_ms` across all of them. No lock store set, or a failing one, skips the run and reports
 * `TypeFailure` or `StoreFailure`.
 *
 * With a telemetry hook in its scope, each run is a span of its own, `interval <Class.method>`, starting a new trace,
 * and records an `interval.run` event with its result: `ok`, `error`, or `skipped` for a shared run another process
 * took.
 *
 * @example
 *
 * ```ts
 * class Rates {
 *
 *   @Method.Interval({
 *     every_ms: 60_000,
 *     immediate: true,
 *   })
 *   @Method.Timeout({ timeout_ms: 10_000 })
 *   async refresh (signal?: AbortSignal): Promise<void> { … }
 *
 * }
 * ```
 */
export function Interval (args: IntervalArgs): TypedMethodDecorator<IntervalMethod> {
  return startingDecorator(intervalOf(checkArgs(args)))
}

/**
 * @description The function form of `Method.Interval`: `Fn.Interval(args)(fn)` returns a wrapper of `fn`'s type and
 * name, and `fn` runs every `every_ms` until `TsFoundation.dispose(wrapper)`.
 */
export function IntervalFn (args: IntervalArgs): FnDecorator<IntervalMethod> {
  return startingFn(intervalOf(checkArgs(args)))
}
