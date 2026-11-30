import { IssueTransformer } from '../../exceptions'
import {
  BusStore,
  CacheStore,
  LockStore,
  QueueStore,
  RateStore,
} from '../../stores'
import { Combine } from '../../types'

/**
 * @description The default stores decorators use for `shared` state; a store named as `undefined` is removed.
 */
export type TsFoundationStores = {
  bus?: BusStore | undefined
  cache?: CacheStore | undefined
  lock?: LockStore | undefined
  queue?: QueueStore | undefined
  rate?: RateStore | undefined
}

export type LogLevel = 'debug' | 'error' | 'info' | 'warn'

/**
 * @description One log record; its fields mirror a `Failure`, with `cause` holding the error behind it.
 */
export type LogArgs = {
  args?: object | undefined
  cause?: unknown
  code?: string | undefined
  level: LogLevel
  message: string
  method: string
  name: string
  scope: string
  sender: string
  span_id?: string | undefined
  stack?: string | undefined
  trace_id?: string | undefined
}

/**
 * @description The logger decorators report to; formatting and transport are its own concern.
 */
export interface Logger {
  log (args: LogArgs): void
}

/**
 * @description `logger` is the logger to report to; `null` reports nothing; `undefined` uses the parent scope's,
 * the console for the global scope.
 */
export type TsFoundationLoggerArgs = {
  logger: Logger | null | undefined
}

/**
 * @description `telemetry` is the hook decorators record to; `null` records nothing; `undefined` uses the parent
 * scope's, none for the global scope.
 */
export type TsFoundationTelemetryArgs = {
  telemetry: Telemetry | null | undefined
}

/**
 * @description `transformers` turn the errors they recognise into issues of the library for `Method.TryCatch`, tried
 * in order; `[]` uses none; `undefined` uses the parent scope's, none for the global scope.
 */
export type TsFoundationTransformersArgs = {
  transformers: readonly IssueTransformer[] | undefined
}

/**
 * @description `every_ms` is how often the scope's local caches drop their expired results from memory; `undefined`
 * uses the parent scope's, every 60 seconds for the global scope.
 */
export type TsFoundationCacheSweepArgs = {
  every_ms: number | undefined
}

export type TsFoundationScopeArgs = {
  name: string
}

export type TelemetryAttributes = Record<string, boolean | number | string | undefined>

export type TelemetryIds = {
  span_id: string
  trace_id: string
}

/**
 * @description How the call of a span ended: `canceled` for an `OperationCanceledIssue`.
 */
export type TelemetryOutcome =
  | {
    error: unknown
    status: 'canceled' | 'error'
  }
  | { status: 'ok' }

export type TelemetrySpan = {
  end: (outcome: TelemetryOutcome) => void
}

/**
 * @description A trace context carried across a message, as text fields (a W3C `traceparent` for OpenTelemetry).
 */
export type TelemetryCarrier = Record<string, string>

/**
 * @description The message a consumer span handles: its channel and the trace context it carries, if any.
 */
export type TelemetryMessage = {
  carrier?: TelemetryCarrier | undefined
  channel: string
}

/**
 * @description A span of `Method.Trace`, of `BroadcastListener` handling a message or of an `Interval` run: `function`
 * is the class and method name, `name` the span's, `message` the message a consumer span handles, `root` a span that
 * starts a trace of its own instead of joining the active one.
 */
export type TelemetrySpanArgs = {
  attributes: TelemetryAttributes
  function: string
  message?: TelemetryMessage
  name: string
  root?: boolean
  scope: string
}

type TelemetryEventBase = {
  decorator: string
  function: string
  scope: string
}

/**
 * @description An event a decorator records, named after the decorator in `decorator` and after the class and method in
 * `function`: `exception` an issue `TryCatch` caught; `retry` the attempt `Retry` is about to make after `error`
 * (`attempt: 2` for the first retry); `cache` how `Instance` or `HashTable` answered, from its cache (`hit`), by
 * running the method (`miss`) or by joining a run in flight (`shared`); `throttled` how long a `Throttle` call waited
 * for its rate; `admitted` how long a `Concurrency` call waited for a slot; `locked` how long a shared `Single` waited
 * for its lease; `skipped` a `Single` call skipped while another runs; `filtered` a call `Filter` skipped; `bulk.sent`
 * a `Bulk` batch, its size, send time and error; `timeout` a `Timeout` deadline reached; `broadcast.published` and
 * `broadcast.received` a message on a channel; `interval.run` an `Interval` run, `ok`, `error`, or `skipped` when
 * another process holds the shared lock. Durations are in milliseconds.
 */
export type TelemetryEvent = Combine<
  & TelemetryEventBase
  & (
    | {
      channel: string
      name: 'broadcast.published' | 'broadcast.received'
    }
    | {
      duration_ms: number
      error?: unknown
      name: 'bulk.sent'
      size: number
    }
    | {
      error: unknown
      name: 'exception'
    }
    | {
      name: 'cache'
      result: 'hit' | 'miss' | 'shared'
    }
    | {
      name: 'admitted' | 'locked' | 'throttled'
      wait_ms: number
    }
    | {
      attempt: number
      error: unknown
      name: 'retry'
    }
    | {
      name: 'interval.run'
      result: 'error' | 'ok' | 'skipped'
    }
    | { name: 'filtered' }
    | { name: 'skipped' }
    | {
      name: 'timeout'
      timeout_ms: number
    }
  )
>

/**
 * @description The telemetry hook decorators record to, `otelTelemetry()` of `@ts-foundation/otel` for
 * OpenTelemetry. `span` runs `run` inside a span active for the code it calls, ended by `run` through `end`, a
 * consumer span continuing the trace its message carries; `event` records an event on the active span; `ids` returns
 * the active span's ids and `inject` its trace context as a carrier, `undefined` without one.
 */
export interface Telemetry {
  event (args: TelemetryEvent): void
  ids (): TelemetryIds | undefined
  inject (): TelemetryCarrier | undefined
  span<T> (args: TelemetrySpanArgs, run: (span: TelemetrySpan) => T): T
}
