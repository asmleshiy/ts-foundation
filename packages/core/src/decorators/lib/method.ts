import { Args } from './args'
import { Broadcast, BroadcastListener } from './broadcast'
import { Bulk } from './bulk'
import { Concurrency } from './concurrency'
import { Cron } from './cron'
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
import { Throttle } from './throttle'
import { Timeout } from './timeout'
import { Trace } from './trace'
import { TryCatch } from './try-catch'

type MethodDecorators = {
  Args: typeof Args
  Broadcast: typeof Broadcast
  BroadcastListener: typeof BroadcastListener
  Bulk: typeof Bulk
  Concurrency: typeof Concurrency
  Cron: typeof Cron
  Delay: typeof Delay
  Filter: typeof Filter
  forget: typeof forget
  HashTable: typeof HashTable
  Instance: typeof Instance
  Interval: typeof Interval
  Once: typeof Once
  Retry: typeof Retry
  Return: typeof Return
  Single: typeof Single
  Throttle: typeof Throttle
  Timeout: typeof Timeout
  Trace: typeof Trace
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
  Throttle,
  Timeout,
  Trace,
  TryCatch,
})
