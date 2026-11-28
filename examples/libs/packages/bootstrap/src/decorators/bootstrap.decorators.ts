import { SetMetadata } from '@nestjs/common'

import { ON_CREATE, ON_RUNNING } from '../const/bootstrap.const'
import type { BootstrapHookArgs, BootstrapHookOptions } from '../types/bootstrap.types'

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

/**
 * @description Marks a provider's method as a startup hook taking `{ app, project }`. `OnCreate` runs once the app is
 * created, before it listens: one that throws, or takes longer than `HOOK_TIMEOUT_MS`, stops startup. `OnRunning`
 * runs once the app listens: one that throws or times out is logged and the app keeps running.
 *
 * @example
 *
 * ```ts
 * @Bootstrap.OnCreate({ priority: -100 })
 * onCreated ({ app, project }: BootstrapHookArgs): void { … }
 * ```
 */
export const Bootstrap = Object.freeze({
  OnCreate: hookOf(ON_CREATE),
  OnRunning: hookOf(ON_RUNNING),
})
