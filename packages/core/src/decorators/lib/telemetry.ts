import { TsFoundationScope } from '../../lifecycle/lib/scope'
import {
  Telemetry,
  TelemetryCarrier,
  TelemetryEvent,
  TelemetryIds,
  TelemetryOutcome,
  TelemetrySpan,
  TelemetrySpanArgs,
} from '../../lifecycle/lib/types'
import { isCanceled } from '../../operators/lib/caught'

import { isPromiseLike } from './promise'

type Settled = {
  error?: unknown
  result?: unknown
  threw: boolean
}

const outcomeOf = (e: unknown): TelemetryOutcome => ({
  error: e,
  status: isCanceled(e) ? 'canceled' : 'error',
})

/**
 * @description Records an event to the scope's telemetry hook, if any; a failing hook is ignored.
 */
export const recordEvent = (scope: TsFoundationScope, event: TelemetryEvent): void => {
  try {
    scope.telemetry?.event(event)
  }
  catch {
    // a failing hook never fails the call
  }
}

/**
 * @description The ids of the active span from the scope's telemetry hook; `undefined` without a hook, a span, or
 * when the hook fails.
 */
export const traceIdsOf = (scope: TsFoundationScope): TelemetryIds | undefined => {
  try {
    return scope.telemetry?.ids()
  }
  catch {
    return undefined
  }
}

/**
 * @description The trace context of the active span from the scope's telemetry hook, to carry across a message;
 * `undefined` without a hook, a span, or when the hook fails.
 */
export const carrierOf = (scope: TsFoundationScope): TelemetryCarrier | undefined => {
  try {
    return scope.telemetry?.inject()
  }
  catch {
    return undefined
  }
}

/**
 * @description Runs `run` inside a span of `telemetry`, ended once its result settles. A hook that fails before
 * running `run` gets it run without a span; one that fails after gets `run`'s own result or error.
 */
export const traced = (telemetry: Telemetry, args: TelemetrySpanArgs, run: () => unknown): unknown => {
  let settled: Settled | undefined

  const inSpan = (span: TelemetrySpan): unknown => {
    const end = (outcome: TelemetryOutcome): void => {
      try {
        span.end(outcome)
      }
      catch {
        // a failing hook never fails the call
      }
    }

    let result: unknown

    try {
      result = run()
    }
    catch (e: unknown) {
      settled = {
        error: e,
        threw: true,
      }
      end(outcomeOf(e))

      throw e
    }

    if (!isPromiseLike(result)) {
      settled = {
        result,
        threw: false,
      }
      end({ status: 'ok' })

      return result
    }

    const returned = Promise
      .resolve(result)
      .then(
        value => {
          end({ status: 'ok' })

          return value
        },
        (e: unknown) => {
          end(outcomeOf(e))

          throw e
        },
      )

    settled = {
      result: returned,
      threw: false,
    }

    return returned
  }

  try {
    return telemetry.span(args, inSpan)
  }
  catch {
    if (!settled) return run()
    if (settled.threw) throw settled.error

    return settled.result
  }
}
