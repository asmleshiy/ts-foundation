import { Args } from './args'
import { Broadcast, BroadcastListener } from './broadcast'
import { Bulk } from './bulk'
import { Concurrency } from './concurrency'
import { Cron } from './cron'
import { Dedupe } from './dedupe'
import { Delay } from './delay'
import { Filter } from './filter'
import { forget } from './forget'
import { HashTable } from './hash-table'
import { Instance } from './instance'
import { Interval } from './interval'
import { Once } from './once'
import { Retry } from './retry'
import { Return } from './return'
import { Single } from './single'
import { Split } from './split'
import { Tap } from './tap'
import { Throttle } from './throttle'
import { Timeout } from './timeout'
import { Trace } from './trace'
import { TryCatch } from './try-catch'

type MethodDecorators = {

  /**
   * @description Maps or validates the method's arguments before it runs, one entry of `of` per position. See
   * {@link Args}.
   */
  Args: typeof Args

  /** @description Publishes what the method resolves to on `channel`, then resolves to it. See {@link Broadcast}. */
  Broadcast: typeof Broadcast

  /**
   * @description Calls the method with the data of every message published on `channel`. See {@link BroadcastListener}.
   */
  BroadcastListener: typeof BroadcastListener

  /**
   * @description Collects the entries of every call into batches and calls the method once per batch. See {@link Bulk}.
   */
  Bulk: typeof Bulk

  /**
   * @description Keeps at most `limit` calls of the method running at once, shared by every instance. See
   * {@link Concurrency}.
   */
  Concurrency: typeof Concurrency

  /** @description Runs the method at the times of the cron expression `at`. See {@link Cron}. */
  Cron: typeof Cron

  /**
   * @description Skips a call, or the entries of a batch, already handled within `ttl_ms`. See {@link Dedupe}.
   */
  Dedupe: typeof Dedupe

  /** @description Waits `delay_ms`, or a random time up to `max_delay_ms`, before each call. See {@link Delay}. */
  Delay: typeof Delay

  /**
   * @description Runs the method only when `if` returns `true`; otherwise the call resolves to `undefined`. See
   * {@link Filter}.
   */
  Filter: typeof Filter

  /**
   * @description Drops a cached result of a shared `Instance` or `HashTable` before its `ttl_ms`, in every process. See
   * {@link forget}.
   */
  forget: typeof forget

  /** @description Caches the method's results by its arguments, per instance. See {@link HashTable}. */
  HashTable: typeof HashTable

  /**
   * @description Caches the method's first result per instance and returns it on every later call. See
   * {@link Instance}.
   */
  Instance: typeof Instance

  /** @description Runs the method every `every_ms`, a run never overlapping the previous one. See {@link Interval}. */
  Interval: typeof Interval

  /** @description Runs the method until a call succeeds; later calls do nothing. See {@link Once}. */
  Once: typeof Once

  /** @description Calls the method again after a failure, up to `count` retries. See {@link Retry}. */
  Retry: typeof Retry

  /** @description Validates or maps the method's result, as `Method.Args` does its arguments. See {@link Return}. */
  Return: typeof Return

  /** @description Runs one call of the method at a time, per instance. See {@link Single}. */
  Single: typeof Single

  /**
   * @description Sends a failed batch again in parts, so the entries that make it fail no longer cost the others. See
   * {@link Split}.
   */
  Split: typeof Split

  /**
   * @description Sends an entry picked from each call's arguments, result or issue to a channel or a sink, the call
   * passed through unchanged. See {@link Tap}.
   */
  Tap: typeof Tap

  /**
   * @description Starts at most `limit` calls of the method in any `per_ms` window, shared by every instance. See
   * {@link Throttle}.
   */
  Throttle: typeof Throttle

  /**
   * @description Rejects a call that has not settled within `timeout_ms` with `OperationTimedOutIssue`. See
   * {@link Timeout}.
   */
  Timeout: typeof Timeout

  /** @description Runs each call in a span of the scope's telemetry hook, named `Class.method`. See {@link Trace}. */
  Trace: typeof Trace

  /**
   * @description Catches what the method throws, or its promise rejects with, and gives it the shape of the library.
   * See {@link TryCatch}.
   */
  TryCatch: typeof TryCatch

}

/**
 * @description Method decorators. Each one works with `experimentalDecorators` and with standard
 * decorators.
 *
 * A call is canceled by an `AbortSignal` among its arguments, bare or as `{ signal }`: once it aborts, the call rejects
 * with `OperationCanceledIssue` (the signal's `reason` as `cause`) instead of waiting in a `Throttle` or `Concurrency`
 * queue, a `Delay`, a `Retry` backoff or a run shared with other callers (`Instance`, `HashTable`, `Once`), and a
 * signal aborted before the call rejects without running the method. The method still receives its arguments, signal
 * included. A shared run gets a signal of its own, aborted only once every caller waiting on it has aborted, and a
 * `Timeout` one that also aborts at its deadline; either takes the caller's place in the arguments. `HashTable` keys
 * the arguments without the signal. `TryCatch` ignores signals.
 *
 * Every decorator takes a `scope` option, a scope from `TsFoundation.newScope`, whose logger and stores it uses and
 * which `TsFoundation.dispose(scope)` settles; without it, the global scope. `scope.Method` holds the same
 * decorators with the scope passed to each. Once the scope has a telemetry hook (`setTelemetry`), `Trace` opens a
 * span per call and the other decorators record events on the active span.
 *
 * `Method.forget({ shared, id })` drops a shared cache entry of `Instance` or `HashTable` before its `ttl_ms`;
 * `Method.forget({ name, id })` clears their local caches declared with that `name`.
 */
export const Method: Readonly<MethodDecorators> = Object.freeze({
  Args,
  Broadcast,
  BroadcastListener,
  Bulk,
  Concurrency,
  Cron,
  Dedupe,
  Delay,
  Filter,
  forget,
  HashTable,
  Instance,
  Interval,
  Once,
  Retry,
  Return,
  Single,
  Split,
  Tap,
  Throttle,
  Timeout,
  Trace,
  TryCatch,
})
