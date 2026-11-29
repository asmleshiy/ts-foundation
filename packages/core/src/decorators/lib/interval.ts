import {
  FailureInstance,
  isIssue,
  OperationCanceledIssue,
  TypeFailure,
} from '../../exceptions'
import { registerDisposer } from '../../lifecycle/lib/registry'
import { scopeOf, TsFoundationScope } from '../../lifecycle/lib/scope'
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
  DECORATOR,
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

type Checked = {
  every_ms: number
  foundation_scope: TsFoundationScope
  immediate: boolean
  shared?: string | undefined
}

type Schedule = Combine<
  & Checked
  & Started
>

type Timer = ReturnType<typeof setTimeout>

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
 * @description Runs `method` every `every_ms` after the previous run settles, until `TsFoundation.dispose(owner)`.
 */
const schedule = ({
  every_ms,
  foundation_scope: foundationScope,
  immediate,
  method,
  owner,
  self,
  shared,
}: Schedule): void => {
  const controller = new AbortController()
  const sender = classNameOf(self) ?? 'unknown'
  const fn = qualifiedName(self, method.name)
  const invoke = async (): Promise<unknown> => method.call(self, controller.signal)
  const attempt = shared === undefined
    ? async (): Promise<boolean> => {
      await invoke()

      return true
    }
    : sharedRun({
      every_ms,
      foundation_scope: foundationScope,
      method: method.name,
      run: invoke,
      shared,
    })

  let stopped = false
  let timer: Timer | undefined
  let running: Promise<void> | undefined

  const record = (result: 'error' | 'ok' | 'skipped'): void => recordEvent(foundationScope, {
    decorator: DECORATOR,
    function: fn,
    name: 'interval.run',
    result,
    scope: foundationScope.name,
  })

  const execute = async (): Promise<void> => {
    try {
      record(await attempt() ? 'ok' : 'skipped')
    }
    catch (caught: unknown) {
      if (!isCanceled(caught)) record('error')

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
          name: `interval ${ fn }`,
          root: true,
          scope: foundationScope.name,
        }, execute)
        : execute())
    }
    catch (caught: unknown) {
      report({
        picked: undefined,
        issue: isIssue(caught)
          ? caught
          : new FailureInstance({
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
    }
  }

  const next = (delay_ms: number): void => {
    timer = setTimeout(tick, delay_ms)
    unref(timer)
  }

  function tick (): void {
    timer = undefined
    running = run().finally(() => {
      running = undefined

      if (!stopped) next(every_ms)
    })
  }

  next(immediate ? 0 : every_ms)

  registerDisposer(owner, async () => {
    stopped = true
    clearTimeout(timer)
    controller.abort(new OperationCanceledIssue())
    await running
  }, foundationScope)
}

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
  const checked = checkArgs(args)

  return startingDecorator(started => schedule({
    ...started,
    ...checked,
  }))
}

/**
 * @description The function form of `Method.Interval`: `Fn.Interval(args)(fn)` returns a wrapper of `fn`'s type and
 * name, and `fn` runs every `every_ms` until `TsFoundation.dispose(wrapper)`.
 */
export function IntervalFn (args: IntervalArgs): FnDecorator<IntervalMethod> {
  const checked = checkArgs(args)

  return startingFn(started => schedule({
    ...started,
    ...checked,
  }))
}
