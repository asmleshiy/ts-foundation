import { TypeFailure } from '../../exceptions'
import { scopeOf } from '../../lifecycle/lib/scope'
import { TelemetryAttributes } from '../../lifecycle/lib/types'

import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  TraceArgs,
  TraceDecorator,
  TraceFnDecorator,
} from './method.types'
import { traced } from './telemetry'

const DECORATOR = 'Method.Trace'

const buildTrace = <P extends unknown[] = unknown[]> (args?: TraceArgs<P>): Wrap => {
  const { attributes } = args || {}

  if (attributes !== undefined && typeof attributes !== 'function') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a function as attributes` })
  }

  const foundationScope = scopeOf(DECORATOR, args?.scope)

  const attributesOf = (params: unknown[]): TelemetryAttributes => {
    try {
      return attributes?.(...(params as P)) ?? {}
    }
    catch {
      return {}
    }
  }

  return (method, scope) => call => {
    const { telemetry } = foundationScope

    if (!telemetry) return method(call)

    const name = scope.functionOf(call.self)

    return traced(telemetry, {
      attributes: attributesOf(call.params),
      function: name,
      name,
      scope: foundationScope.name,
    }, () => method(call))
  }
}

/**
 * @description Runs each call in a span of the scope's telemetry hook, named after the class and method
 * (`Class.method`), active for the code it calls, so the other decorators record their events on it. `attributes`
 * picks span attributes from the arguments; a throwing `attributes` adds none. The span ends once the call settles:
 * an error sets its status, a canceled call (`OperationCanceledIssue`) leaves it unset. Without a hook in its
 * scope, the method is called directly; a failing hook never fails the call.
 *
 * @example
 *
 * ```ts
 * class Billing {
 *
 *   @Method.Trace({ attributes: (id: string) => ({ 'invoice.id': id }) })
 *   @Method.Retry({ count: 3 })
 *   async charge (id: string): Promise<void> { … }
 *
 * }
 * ```
 */
export function Trace<P extends unknown[] = unknown[]> (args?: TraceArgs<P>): TraceDecorator<P> {
  return decorate(buildTrace(args))
}

/**
 * @description The function form of `Method.Trace`: `Fn.Trace(args)(fn)` returns a wrapper of `fn`'s type, its
 * spans named after the function.
 */
export function TraceFn<P extends unknown[] = unknown[]> (args?: TraceArgs<P>): TraceFnDecorator<P> {
  return decorateFn(buildTrace(args))
}
