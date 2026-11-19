import { Broadcast, BroadcastListener } from './broadcast'
import { BulkEmitter } from './bulk-emitter'
import { Delay } from './delay'
import { HashTable } from './hash-table'
import { Instance } from './instance'
import { Once } from './once'
import { Retry } from './retry'
import { Single } from './single'
import { Throttle } from './throttle'
import { Timeout } from './timeout'
import { TryCatch } from './try-catch'

type MethodDecorators = {
  Broadcast: typeof Broadcast
  BroadcastListener: typeof BroadcastListener
  BulkEmitter: typeof BulkEmitter
  Delay: typeof Delay
  HashTable: typeof HashTable
  Instance: typeof Instance
  Once: typeof Once
  Retry: typeof Retry
  Single: typeof Single
  Throttle: typeof Throttle
  Timeout: typeof Timeout
  TryCatch: typeof TryCatch
}

/**
 * @description Method decorators. Each one works with `experimentalDecorators` and with standard
 * decorators.
 *
 * A call is canceled by an `AbortSignal` among its arguments, bare or as `{ signal }`: once it aborts, the call
 * rejects with `OperationCanceledIssue` (the signal's `reason` as `cause`) instead of waiting in a `Throttle`
 * queue, a `Delay`, a `Retry` backoff or a run shared with other callers (`Instance`, `HashTable`, `Once`), and a
 * signal aborted before the call rejects without running the method. The method still receives its arguments,
 * signal included. A shared run gets a signal of its own, aborted only once every caller waiting on it has
 * aborted, and a `Timeout` one that also aborts at its deadline; either takes the caller's place in the
 * arguments. `HashTable` keys the arguments without the signal. `TryCatch` ignores signals.
 *
 * Every decorator takes a `scope` option, a scope from `TsFoundation.newScope`, whose logger and stores it uses and
 * which `TsFoundation.dispose(scope)` settles; without it, the global scope. `scope.Method` holds the same
 * decorators with the scope passed to each.
 */
export const Method: Readonly<MethodDecorators> = Object.freeze({
  Broadcast,
  BroadcastListener,
  BulkEmitter,
  Delay,
  HashTable,
  Instance,
  Once,
  Retry,
  Single,
  Throttle,
  Timeout,
  TryCatch,
})
