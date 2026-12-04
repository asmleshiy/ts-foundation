import { SetMetadata } from '@nestjs/common'
import type { FilterDecorator } from '@ts-foundation/core/decorators'
import { Method } from '@ts-foundation/core/decorators'

import { ON_CREATE, ON_RUNNING } from '../const/bootstrap.const'
import type { BootstrapHookArgs, BootstrapHookOptions } from '../types/bootstrap.types'
import { isBootstrapRunning } from '../utils/bootstrap-running'

/**
 * @description A hook takes the args of any app: the CLI's context, or the served app for a hook needing HTTP.
 */
type HookDecorator = <T extends (args: BootstrapHookArgs<never>) => Promise<void> | void>(
  target: object,
  method: string | symbol,
  descriptor: TypedPropertyDescriptor<T>,
) => void

const hookOf = (key: symbol) => (options?: BootstrapHookOptions): HookDecorator => {
  const { priority = 0 } = options || {}

  return (target, method, descriptor) => {
    SetMetadata(key, priority)(target, method, descriptor)
  }
}

const ifRunning = (): FilterDecorator<[]> => Method.Filter({ if: isBootstrapRunning })

/**
 * @description `OnCreate` and `OnRunning` mark a provider's method as a startup hook taking `{ app, project }`.
 * `OnCreate` runs once the app is created, before it listens: one that throws, or takes longer than
 * `HOOK_TIMEOUT_MS`, stops startup. `OnRunning` runs once the app listens: one that throws or times out is logged
 * and the app keeps running.
 *
 * `IfRunning` skips a call made before the app runs or once it shuts down: `Method.Filter` on whether the app of
 * this process runs, so a skipped call resolves to `undefined`, records `filtered` and reaches nothing under it;
 * the method's promise must be able to resolve to `undefined`. The app runs from the moment it listens, before the
 * `OnRunning` hooks, so a hook can call such a method; the CLI never runs, so there every call is skipped. Under
 * `Method.Interval({ immediate: true })`, the immediate run, made as the instance is created, is skipped, and the
 * first run comes `every_ms` later.
 *
 * @example
 *
 * ```ts
 * @Bootstrap.OnCreate({ priority: -100 })
 * onCreated ({ app, project }: BootstrapHookArgs): void { … }
 *
 * @Method.Interval({
 *   every_ms: 5_000,
 *   immediate: true,
 * })
 * @Bootstrap.IfRunning()
 * @Method.Broadcast({ channel: RatesRefreshed })
 * async refresh (): Promise<Rates | undefined> { … }
 * ```
 */
export const Bootstrap = Object.freeze({
  IfRunning: ifRunning,
  OnCreate: hookOf(ON_CREATE),
  OnRunning: hookOf(ON_RUNNING),
})
