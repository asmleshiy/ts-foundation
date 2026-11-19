import { AsyncLocalStorage } from 'node:async_hooks'

import {
  Telemetry,
  TelemetryCarrier,
  TelemetryEvent,
  TelemetryIds,
  TelemetryOutcome,
  TelemetrySpanArgs,
} from '../../lifecycle'

export type RecordingTelemetry = {
  events: TelemetryEvent[]
  outcomes: TelemetryOutcome[]
  spans: TelemetrySpanArgs[]
  telemetry: Telemetry
}

/**
 * @description A telemetry hook that records what it gets; a span is active for the code it runs, its ids
 * derived from its name.
 */
export const recordingTelemetry = (): RecordingTelemetry => {
  const active = new AsyncLocalStorage<TelemetryIds>()
  const events: TelemetryEvent[] = []
  const outcomes: TelemetryOutcome[] = []
  const spans: TelemetrySpanArgs[] = []

  return {
    events,
    outcomes,
    spans,
    telemetry: {
      event: event => {
        events.push(event)
      },
      ids: () => active.getStore(),
      inject: () => carrierOf(active.getStore()),
      span: (args, run) => {
        spans.push(args)

        return active.run(idsOf(args.name), () => run({ end: outcome => outcomes.push(outcome) }))
      },
    },
  }
}

/**
 * @description The carrier of a span's ids, as the recording hook injects it.
 */
export const carrierOf = (ids: TelemetryIds | undefined): TelemetryCarrier | undefined =>
  ids && { traceparent: `${ ids.trace_id }-${ ids.span_id }` }

export const idsOf = (name: string): TelemetryIds => ({
  span_id: `span:${ name }`,
  trace_id: `trace:${ name }`,
})
