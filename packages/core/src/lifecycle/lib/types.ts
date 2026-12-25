import { IssueReasonCode, IssueTransformer } from '../../exceptions'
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

  /**
   * The store of `Broadcast`, `BroadcastListener` and the clears of `Method.forget({ name })` across processes.
   */
  bus?: BusStore | undefined

  /**
   * The store of shared `Instance` and `HashTable`.
   */
  cache?: CacheStore | undefined

  /**
   * The store of shared `Single`, `Interval` and `Cron`.
   */
  lock?: LockStore | undefined

  /**
   * The store of shared `Bulk`.
   */
  queue?: QueueStore | undefined

  /**
   * The store of shared `Throttle`.
   */
  rate?: RateStore | undefined
}

export type LogLevel = 'debug' | 'error' | 'info' | 'warn'

/**
 * @description One log record; its fields mirror a `Failure`, with `cause` holding the error behind it.
 */
export type LogArgs = {

  /**
   * The input the failure happened with, with what `logging.args` of `Method.TryCatch` picked.
   */
  args?: object | undefined

  /**
   * The error behind the issue.
   */
  cause?: unknown

  /**
   * The issue's code, `scope.code` or `scope.code.sub`.
   */
  code?: string | undefined

  /**
   * The level the issue is reported at.
   */
  level: LogLevel

  /**
   * The issue's message.
   */
  message: string

  /**
   * The name of the method the issue happened in.
   */
  method: string

  /**
   * The issue's class name.
   */
  name: string

  /**
   * The name of the scope reporting it.
   */
  scope: string

  /**
   * What raised the issue: the class of the method, or the library's decorator.
   */
  sender: string

  /**
   * The active span's id, with a telemetry hook in the scope.
   */
  span_id?: string | undefined

  /**
   * The issue's stack.
   */
  stack?: string | undefined

  /**
   * The active trace's id, with a telemetry hook in the scope.
   */
  trace_id?: string | undefined
}

/**
 * @description The logger decorators report to; formatting and transport are its own concern.
 */
export interface Logger {
  log (args: LogArgs): void
}

/**
 * @description `setLogger` args.
 */
export type TsFoundationLoggerArgs = {

  /**
   * The logger to report to; `null` reports nothing; `undefined` uses the parent scope's, the console for the global
   * scope.
   */
  logger: Logger | null | undefined
}

/**
 * @description `setTelemetry` args.
 */
export type TsFoundationTelemetryArgs = {

  /**
   * The hook decorators record to; `null` records nothing; `undefined` uses the parent scope's, none for the global
   * scope.
   */
  telemetry: Telemetry | null | undefined
}

/**
 * @description `setTransformers` args.
 */
export type TsFoundationTransformersArgs = {

  /**
   * Turn the errors they recognise into issues of the library for `Method.TryCatch`, tried in order; `[]` uses none;
   * `undefined` uses the parent scope's, none for the global scope. They serve every method, so each reads the call's
   * `{ method, params, sender }` with `params` as `unknown[]`.
   */
  transformers: readonly IssueTransformer[] | undefined
}

/**
 * @description What `TsFoundation.scopes(list)` returns: setters that set the global scope and each scope of the list
 * with the same value, each returning the same builder for the next call. A value goes through each scope's own
 * setter, so `undefined` goes back to the default for the global scope and to the global scope's for the others.
 */
export interface TsFoundationScopes {
  setLogger (args: TsFoundationLoggerArgs): TsFoundationScopes
  setTelemetry (args: TsFoundationTelemetryArgs): TsFoundationScopes
  setTransformers (args: TsFoundationTransformersArgs): TsFoundationScopes
}

/**
 * @description `setCacheSweep` args.
 */
export type TsFoundationCacheSweepArgs = {

  /**
   * How often the scope's local caches drop their expired results from memory, in milliseconds; `undefined` uses the
   * parent scope's, `CACHE_SWEEP_MS` (`60_000`) for the global scope.
   */
  every_ms: number | undefined
}

export type TsFoundationScopeArgs = {

  /**
   * The scope's name, in its log records, telemetry and bus channels.
   */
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
 * @description A span of `Method.Trace`, of `BroadcastListener` handling a message or of an `Interval` or `Cron` run.
 */
export type TelemetrySpanArgs = {

  /**
   * The span's attributes, those `Method.Trace`'s `attributes` picked.
   */
  attributes: TelemetryAttributes

  /**
   * The class and method, `Class.method`.
   */
  function: string

  /**
   * The message a consumer span handles.
   */
  message?: TelemetryMessage

  /**
   * The span's name.
   */
  name: string

  /**
   * `true` starts a trace of its own instead of joining the active one.
   */
  root?: boolean

  /**
   * The name of the decorator's scope.
   */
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
 * for its lease; `skipped` a `Single` call skipped while another runs; `filtered` a call `Filter` skipped; `deduped`
 * a call `Dedupe` skipped, or the entries it dropped from a batch, `size` of them (`1` for a call); `bulk.sent`
 * a `Bulk` batch, its size, send time and error; `split` a part `Split` sends again, `halved` after `error` or
 * `retried` for the entries a `BulkFailure` (`error`) marks to retry, with `size` entries; `split.rejected` `size`
 * entries `Split` rejects with the issue in `error`, `failed` or left unsent at `max_calls`; `timeout` a `Timeout` deadline reached; `broadcast.published` and
 * `broadcast.received` a message on a channel, `broadcast.handled` a listener settled on one, `ok` or `error`;
 * `interval.run` an `Interval` run and `cron.run` a `Cron` run, `ok`, `error`, or `skipped` when another process
 * holds the shared lock, `cron.run` also `missed` for a match older than `catch_up_ms`, with the expression `at` that
 * matched and `caught_up: true` on a run made up for a missed match; `issue.reported` an issue reported, once, logged or not (`TryCatch` with `logging`, a failed
 * `Interval` or `Cron` run, a `BroadcastListener` rejection, a bus failure), its `code`, class name and `level`.
 * Durations are in milliseconds.
 */
export type TelemetryEvent = Combine<
  & TelemetryEventBase
  & (
    | {
      channel: string
      name: 'broadcast.published' | 'broadcast.received'
    }
    | {
      channel: string
      name: 'broadcast.handled'
      result: 'error' | 'ok'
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
      code: IssueReasonCode
      error: string
      level: LogLevel
      name: 'issue.reported'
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
      at: string
      caught_up?: boolean
      name: 'cron.run'
      result: 'error' | 'missed' | 'ok' | 'skipped'
    }
    | {
      name: 'interval.run'
      result: 'error' | 'ok' | 'skipped'
    }
    | { name: 'filtered' }
    | {
      name: 'deduped'
      size: number
    }
    | { name: 'skipped' }
    | {
      error: unknown
      name: 'split'
      reason: 'halved' | 'retried'
      size: number
    }
    | {
      error: unknown
      name: 'split.rejected'
      reason: 'failed' | 'max_calls'
      size: number
    }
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
