import { TypeFailure } from '../../exceptions'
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

const DECORATOR = 'Method.Delay'

const checkBound = (name: string, bound: unknown): void => {
  if (bound !== undefined && (typeof bound !== 'number' || !Number.isFinite(bound))) {
    throw new TypeFailure({ message: `${ DECORATOR } takes a finite number as ${ name }` })
  }
}

const buildDelay = (args?: Checkbox<DelayArgs>): Wrap => {
  const { delay_ms, max_delay_ms } = args || {}

  checkBound('delay_ms', delay_ms)
  checkBound('max_delay_ms', max_delay_ms)

  if (max_delay_ms !== undefined && max_delay_ms < (delay_ms ?? 0)) {
    throw new TypeFailure({ message: `${ DECORATOR } takes a max_delay_ms not below delay_ms` })
  }

  scopeOf(DECORATOR, args?.scope)

  const min = Math.max(delay_ms ?? 0, 0)
  const max = Math.max(max_delay_ms ?? min, 0)
  const range = max - min

  const delayOf = (): number => {
    if (!range) return min

    const offset = Math.random() * range

    return Math.round(min + offset)
  }

  return method => async call => {
    const { signal } = call.context

    checkSignal(signal)

    const delay = delayOf()

    if (delay) await abortableSleep(delay, signal)

    return await method(call)
  }
}

/**
 * @description Waits `delay_ms` before each call, or with `max_delay_ms` a uniform random time between the two, so
 * callers released together, by a deploy, a retry storm or a broadcast, do not run together. A bound below `0` counts
 * as `0`, so a missing, zero or negative `delay_ms` alone means no wait. A bound that is not a finite number, or a
 * `max_delay_ms` below `delay_ms`, throws `TypeFailure`.
 *
 * @example
 *
 * ```ts
 * class Webhook {
 *
 *   @Method.Delay({ delay_ms: 500, max_delay_ms: 1_500 })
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
