import { TypeFailure } from '../../exceptions'
import { scopeOf } from '../../lifecycle/lib/scope'

import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  FilterArgs,
  FilterDecorator,
  FilterFnDecorator,
} from './method.types'
import { recordEvent } from './telemetry'

const DECORATOR = 'Method.Filter'

const buildFilter = <P extends unknown[]> (args: FilterArgs<P>): Wrap => {
  const { if: runs } = args || {}

  if (typeof runs !== 'function') throw new TypeFailure({ message: `${ DECORATOR } takes a function as if` })

  const foundationScope = scopeOf(DECORATOR, args.scope)

  return (method, scope) => async call => {
    if (runs(...(call.params as P)) === true) return await method(call)

    recordEvent(foundationScope, {
      decorator: DECORATOR,
      function: scope.functionOf(call.self),
      name: 'filtered',
      scope: foundationScope.name,
    })

    return undefined
  }
}

/**
 * @description Runs the method only when `if`, taking its arguments, returns `true`; otherwise the method is skipped
 * and the call resolves to `undefined`, recording a `filtered` event. An `if` that throws rejects the call with its
 * error. Async methods only, whose promise can resolve to `undefined`: a skipped call always resolves.
 *
 * Above `Instance`, `HashTable`, `Single`, `Throttle`, `Concurrency` or `Bulk`, a skipped call reaches none of them;
 * under `BroadcastListener` it drops a message, under `Interval` or `Cron` a run.
 *
 * @example
 *
 * ```ts
 * class Payments {
 *
 *   @Method.BroadcastListener({ channel: PAYMENTS })
 *   @Method.Filter({ if: (event: PaymentEvent) => event.type === 'paid' })
 *   async onPaid (event: PaymentEvent): Promise<void> { … }
 *
 * }
 * ```
 */
export function Filter<P extends unknown[]> (args: FilterArgs<P>): FilterDecorator<P> {
  return decorate(buildFilter(args))
}

/**
 * @description The function form of `Method.Filter`: `Fn.Filter(args)(fn)` returns a wrapper of `fn`'s type.
 */
export function FilterFn<P extends unknown[]> (args: FilterArgs<P>): FilterFnDecorator<P> {
  return decorateFn(buildFilter(args))
}
