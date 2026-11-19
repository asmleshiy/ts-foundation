import { scopeOf } from '../../lifecycle/lib/scope'
import { Checkbox } from '../../types'

import { abortableSleep, checkSignal } from './abort'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  AsyncMethod,
  DelayArgs,
  FnDecorator,
  TypedMethodDecorator,
} from './method.types'

const buildDelay = (args?: Checkbox<DelayArgs>): Wrap => {
  const { delay_ms } = args || {}

  scopeOf('Method.Delay', args?.scope)

  const delay = typeof delay_ms === 'number' && delay_ms > 0 ? delay_ms : 0

  return method => async call => {
    const { signal } = call.context

    checkSignal(signal)

    if (delay) await abortableSleep(delay, signal)

    return await method(call)
  }
}

/**
 * @description Waits `delay_ms` before each call; a missing, zero or negative `delay_ms` means no wait.
 *
 * @example
 *
 * ```ts
 * class Webhook {
 *
 *   @Method.Delay({ delay_ms: 1_000 })
 *   async confirm (): Promise<void> { … }
 *
 * }
 * ```
 */
export function Delay (args?: Checkbox<DelayArgs>): TypedMethodDecorator<AsyncMethod> {
  return decorate(buildDelay(args))
}

/**
 * @description The function form of `Method.Delay`: `Fn.Delay(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function DelayFn (args?: Checkbox<DelayArgs>): FnDecorator<AsyncMethod> {
  return decorateFn(buildDelay(args))
}
