import { Checkbox } from '../../types'
import { sleep } from '../../utils'

import { decorate } from './decorate'
import { AsyncMethod, DelayArgs, TypedMethodDecorator } from './method.types'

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
  const { delay_ms } = args || {}
  const delay = typeof delay_ms === 'number' && delay_ms > 0 ? delay_ms : 0

  return decorate(method => async function (this: unknown, ...params: unknown[]): Promise<unknown> {
    if (delay) await sleep(delay)

    return await method.apply(this, params)
  })
}
