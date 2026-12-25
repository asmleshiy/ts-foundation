import {
  Attributes,
  context,
  Context,
  Counter,
  defaultTextMapGetter,
  defaultTextMapSetter,
  Exception,
  Histogram,
  isSpanContextValid,
  Meter,
  metrics,
  propagation,
  ROOT_CONTEXT,
  Span,
  SpanKind,
  SpanOptions,
  SpanStatusCode,
  TextMapPropagator,
  trace,
  Tracer,
} from '@opentelemetry/api'
import {
  Telemetry,
  TelemetryCarrier,
  TelemetryEvent,
  TelemetryOutcome,
  TelemetrySpanArgs,
} from '@ts-foundation/core/lifecycle'

const NAME = '@ts-foundation/otel'
const OTHER = '_OTHER'

export type OtelTelemetryArgs = {

  /**
   * Measures the decorators' events with its `ts_foundation.*` instruments; the global OpenTelemetry meter when left
   * out.
   */
  meter?: Meter

  /**
   * Writes the trace context into a `Broadcast` envelope and reads it back for the listener's span; the global
   * OpenTelemetry propagator when left out.
   */
  propagator?: TextMapPropagator

  /**
   * Makes the spans; the global OpenTelemetry tracer when left out.
   */
  tracer?: Tracer
}

/**
 * @description What an error may hold, read without trusting its type.
 */
type ErrorShape = {
  message?: unknown
  name?: unknown
  stack?: unknown
}

type Start = {
  options: SpanOptions
  parent: Context
}

type Instruments = {
  batch_size: Histogram
  cache_requests: Counter
  concurrency_wait: Histogram
  cron_runs: Counter
  deduped: Counter
  filter_skipped: Counter
  handled: Counter
  interval_runs: Counter
  issues_reported: Counter
  lock_skipped: Counter
  lock_wait: Histogram
  published: Counter
  received: Counter
  retries: Counter
  send_duration: Histogram
  split_rejected: Counter
  split_resends: Counter
  throttle_wait: Histogram
  timeouts: Counter
}

// The SDK's default boundaries (0, 5, 10, 25 … 10 000) suit milliseconds; the durations here are in seconds.
const SECONDS_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10, 30, 60] as const
const ENTRIES_BUCKETS = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1_000] as const

const seconds = { advice: { explicitBucketBoundaries: [...SECONDS_BUCKETS] } }

const instrumentsOf = (meter: Meter): Instruments => ({
  batch_size: meter.createHistogram('ts_foundation.bulk.batch.size', {
    advice: { explicitBucketBoundaries: [...ENTRIES_BUCKETS] },
    description: 'Entries in a batch Bulk sent',
    unit: '{entry}',
  }),
  cache_requests: meter.createCounter('ts_foundation.cache.requests', {
    description: 'Calls Instance and HashTable answered, by result',
    unit: '{request}',
  }),
  concurrency_wait: meter.createHistogram('ts_foundation.concurrency.wait.duration', {
    ...seconds,
    description: 'Time a Concurrency call waited for a slot',
    unit: 's',
  }),
  cron_runs: meter.createCounter('ts_foundation.cron.runs', {
    description: 'Runs Cron made, by result',
    unit: '{run}',
  }),
  deduped: meter.createCounter('ts_foundation.dedupe.skipped', {
    description: 'Calls and batch entries Dedupe skipped as repeats',
    unit: '{entry}',
  }),
  filter_skipped: meter.createCounter('ts_foundation.filter.skipped', {
    description: 'Calls Filter skipped',
    unit: '{call}',
  }),
  handled: meter.createCounter('ts_foundation.broadcast.handled', {
    description: 'Messages BroadcastListener settled on, by result',
    unit: '{message}',
  }),
  interval_runs: meter.createCounter('ts_foundation.interval.runs', {
    description: 'Runs Interval made, by result',
    unit: '{run}',
  }),
  issues_reported: meter.createCounter('ts_foundation.issues.reported', {
    description: 'Issues reported, once each, logged or not',
    unit: '{issue}',
  }),
  lock_skipped: meter.createCounter('ts_foundation.lock.skipped', {
    description: 'Calls Single skipped while another run held the lock',
    unit: '{call}',
  }),
  lock_wait: meter.createHistogram('ts_foundation.lock.wait.duration', {
    ...seconds,
    description: 'Time a shared Single waited for its lease',
    unit: 's',
  }),
  published: meter.createCounter('ts_foundation.broadcast.published', {
    description: 'Messages Broadcast published',
    unit: '{message}',
  }),
  received: meter.createCounter('ts_foundation.broadcast.received', {
    description: 'Messages BroadcastListener received',
    unit: '{message}',
  }),
  retries: meter.createCounter('ts_foundation.retry.attempts', {
    description: 'Attempts Retry made after a failed one',
    unit: '{attempt}',
  }),
  send_duration: meter.createHistogram('ts_foundation.bulk.send.duration', {
    ...seconds,
    description: 'Time Bulk took to send a batch',
    unit: 's',
  }),
  split_rejected: meter.createCounter('ts_foundation.split.rejected', {
    description: 'Entries Split rejected, by reason',
    unit: '{entry}',
  }),
  split_resends: meter.createCounter('ts_foundation.split.resends', {
    description: 'Parts Split sent again, by reason',
    unit: '{part}',
  }),
  throttle_wait: meter.createHistogram('ts_foundation.throttle.wait.duration', {
    ...seconds,
    description: 'Time a Throttle call waited for its rate',
    unit: 's',
  }),
  timeouts: meter.createCounter('ts_foundation.timeouts', {
    description: 'Calls Timeout ended at their deadline',
    unit: '{call}',
  }),
})

const secondsOf = (ms: number): number => ms / 1_000

/**
 * @description The type of an error for `error.type`: its `name`, `_OTHER` for a value without one.
 */
const errorTypeOf = (error: unknown): string => {
  const { name } = (typeof error === 'object' && error !== null ? error : {}) as ErrorShape

  return typeof name === 'string' && name !== '' ? name : OTHER
}

const exceptionOf = (error: unknown): Exception => {
  if (typeof error !== 'object' || error === null) return String(error)

  const { message, stack } = error as ErrorShape

  return {
    message: typeof message === 'string' ? message : String(error),
    name: errorTypeOf(error),
    ...typeof stack === 'string' ? { stack } : {},
  }
}

/**
 * @description The telemetry hook on OpenTelemetry, for `TsFoundation.setTelemetry({ telemetry })` or a scope's.
 * `Method.Trace` calls become spans of `tracer`, active for the code they call; the other decorators' events become
 * events of the active span, unless it has ended, and measurements of `meter`'s instruments (`ts_foundation.*`,
 * durations in seconds).
 * An error ending a span is recorded as its exception, once per error across the hook, and sets its status to error
 * with `error.type`; a canceled call adds a `canceled` event and leaves the status unset. `propagator` writes the
 * active trace context into a `Broadcast` envelope and reads it back for the `BroadcastListener` consumer span,
 * `process <channel>`. An `Interval` or `Cron` run is a span starting a trace of its own, whatever context its timer
 * inherited. A tracer, meter or propagator left out comes from the global OpenTelemetry API, a no-op until an SDK
 * registers one.
 *
 * @example
 *
 * ```ts
 * import { TsFoundation } from '@ts-foundation/core'
 * import { otelTelemetry } from '@ts-foundation/otel'
 *
 * TsFoundation.setTelemetry({ telemetry: otelTelemetry() })
 * ```
 */
export const otelTelemetry = (args?: OtelTelemetryArgs): Telemetry => {
  const {
    meter = metrics.getMeter(NAME),
    propagator = propagation,
    tracer = trace.getTracer(NAME),
  } = args || {}
  const instruments = instrumentsOf(meter)
  const recorded = new WeakSet<object>()

  const recordException = (span: Span | undefined, error: unknown): void => {
    if (!span) return

    if (typeof error === 'object' && error !== null) {
      if (recorded.has(error)) return

      recorded.add(error)
    }

    span.recordException(exceptionOf(error))
  }

  const end = (span: Span, outcome: TelemetryOutcome): void => {
    if (outcome.status === 'canceled') span.addEvent('canceled')

    if (outcome.status === 'error') {
      const exception = exceptionOf(outcome.error)

      recordException(span, outcome.error)
      span.setAttribute('error.type', errorTypeOf(outcome.error))
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: typeof exception === 'string' ? exception : exception.message,
      })
    }

    span.end()
  }

  const measure = (event: TelemetryEvent, attributes: Attributes): Attributes => {
    switch (event.name) {
      case 'admitted':
        instruments.concurrency_wait.record(secondsOf(event.wait_ms), attributes)

        return { 'ts_foundation.wait.duration': secondsOf(event.wait_ms) }
      case 'broadcast.handled':
        instruments.handled.add(1, attributes)

        return {}
      case 'broadcast.published':
        instruments.published.add(1, attributes)

        return {}
      case 'broadcast.received':
        instruments.received.add(1, attributes)

        return {}
      case 'bulk.sent':
        instruments.batch_size.record(event.size, attributes)
        instruments.send_duration.record(secondsOf(event.duration_ms), attributes)

        return {
          'ts_foundation.bulk.duration': secondsOf(event.duration_ms),
          'ts_foundation.bulk.size': event.size,
        }
      case 'cache':
        instruments.cache_requests.add(1, attributes)

        return {}
      case 'cron.run':
        instruments.cron_runs.add(1, attributes)

        return { 'ts_foundation.cron.at': event.at }
      case 'deduped':
        instruments.deduped.add(event.size, attributes)

        return { 'ts_foundation.dedupe.size': event.size }
      case 'exception':
        return {}
      case 'filtered':
        instruments.filter_skipped.add(1, attributes)

        return {}
      case 'interval.run':
        instruments.interval_runs.add(1, attributes)

        return {}
      case 'issue.reported':
        instruments.issues_reported.add(1, attributes)

        return {}
      case 'locked':
        instruments.lock_wait.record(secondsOf(event.wait_ms), attributes)

        return { 'ts_foundation.wait.duration': secondsOf(event.wait_ms) }
      case 'retry':
        instruments.retries.add(1, attributes)

        return { 'ts_foundation.retry.attempt': event.attempt }
      case 'skipped':
        instruments.lock_skipped.add(1, attributes)

        return {}
      case 'split':
        instruments.split_resends.add(1, attributes)

        return { 'ts_foundation.split.size': event.size }
      case 'split.rejected':
        instruments.split_rejected.add(event.size, attributes)

        return { 'ts_foundation.split.size': event.size }
      case 'throttled':
        instruments.throttle_wait.record(secondsOf(event.wait_ms), attributes)

        return { 'ts_foundation.wait.duration': secondsOf(event.wait_ms) }
      case 'timeout':
        instruments.timeouts.add(1, attributes)

        return { 'ts_foundation.timeout': secondsOf(event.timeout_ms) }
      default: {
        const unknown: never = event

        return unknown
      }
    }
  }

  /**
   * @description The attributes an event's span event and measurements share: where it comes from, plus the
   * result, the error type or the channel.
   */
  const attributesOf = (event: TelemetryEvent): Attributes => {
    const attributes: Attributes = {
      'code.function.name': event.function,
      'ts_foundation.decorator': event.decorator,
      'ts_foundation.scope': event.scope,
    }

    if (event.name === 'cache') attributes['ts_foundation.cache.result'] = event.result
    if (event.name === 'cron.run') {
      attributes['ts_foundation.cron.result'] = event.result
      if (event.caught_up) attributes['ts_foundation.cron.caught_up'] = true
    }
    if (event.name === 'interval.run') attributes['ts_foundation.interval.result'] = event.result
    if (event.name === 'issue.reported') {
      attributes['error.type'] = event.error
      attributes['ts_foundation.issue.code'] = event.code
      attributes['ts_foundation.log.level'] = event.level
    }
    if (event.name === 'retry') attributes['error.type'] = errorTypeOf(event.error)
    if (event.name === 'split' || event.name === 'split.rejected') {
      attributes['error.type'] = errorTypeOf(event.error)
      attributes['ts_foundation.split.reason'] = event.reason
    }
    if (event.name === 'bulk.sent' && 'error' in event) attributes['error.type'] = errorTypeOf(event.error)
    if (event.name === 'broadcast.handled') attributes['ts_foundation.broadcast.result'] = event.result
    if (
      event.name === 'broadcast.handled'
      || event.name === 'broadcast.published'
      || event.name === 'broadcast.received'
    ) {
      attributes['messaging.destination.name'] = event.channel
    }

    return attributes
  }

  /**
   * @description The options and parent context of a span: a consumer span for a message, continuing the trace it
   * carries; otherwise an internal one under the active span, or starting a trace of its own when `root`.
   */
  const startOf = ({
    attributes,
    function: fn,
    message,
    root,
    scope,
  }: TelemetrySpanArgs): Start => {
    const options: SpanOptions = {
      attributes: {
        ...attributes,
        'code.function.name': fn,
        'ts_foundation.scope': scope,
      },
    }

    if (!message) {
      return {
        options,
        parent: root ? ROOT_CONTEXT : context.active(),
      }
    }

    return {
      options: {
        attributes: {
          ...options.attributes,
          'messaging.destination.name': message.channel,
          'messaging.operation.type': 'process',
        },
        kind: SpanKind.CONSUMER,
      },
      parent: message.carrier
        ? propagator.extract(context.active(), message.carrier, defaultTextMapGetter)
        : context.active(),
    }
  }

  return {
    event: event => {
      const active = trace.getActiveSpan()
      const span = active?.isRecording() ? active : undefined

      if (event.name === 'exception') {
        recordException(span, event.error)

        return
      }

      const attributes = attributesOf(event)
      const details = measure(event, attributes)

      span?.addEvent(event.name, {
        ...attributes,
        ...details,
      })
    },
    ids: () => {
      const spanContext = trace.getActiveSpan()?.spanContext()

      if (!spanContext || !isSpanContextValid(spanContext)) return undefined

      return {
        span_id: spanContext.spanId,
        trace_id: spanContext.traceId,
      }
    },
    inject: () => {
      const carrier: TelemetryCarrier = {}

      propagator.inject(context.active(), carrier, defaultTextMapSetter)

      return Object.keys(carrier).length ? carrier : undefined
    },
    span: (args, run) => {
      const { options, parent } = startOf(args)

      return tracer.startActiveSpan(args.name, options, parent, span => run({ end: outcome => end(span, outcome) }))
    },
  }
}
