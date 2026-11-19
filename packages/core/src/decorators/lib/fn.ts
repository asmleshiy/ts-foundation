import { BroadcastFn, BroadcastListenerFn } from './broadcast'
import { BulkEmitterFn } from './bulk-emitter'
import { compose } from './compose'
import { DelayFn } from './delay'
import { HashTableFn } from './hash-table'
import { InstanceFn } from './instance'
import { OnceFn } from './once'
import { RetryFn } from './retry'
import { SingleFn } from './single'
import { ThrottleFn } from './throttle'
import { TimeoutFn } from './timeout'
import { TryCatchFn } from './try-catch'

type FnDecorators = {
  Broadcast: typeof BroadcastFn
  BroadcastListener: typeof BroadcastListenerFn
  BulkEmitter: typeof BulkEmitterFn
  compose: typeof compose
  Delay: typeof DelayFn
  HashTable: typeof HashTableFn
  Instance: typeof InstanceFn
  Once: typeof OnceFn
  Retry: typeof RetryFn
  Single: typeof SingleFn
  Throttle: typeof ThrottleFn
  Timeout: typeof TimeoutFn
  TryCatch: typeof TryCatchFn
}

/**
 * @description The `Method` decorators for plain functions: `Fn.Retry(args)(fn)` takes the args of
 * `Method.Retry` and returns a wrapper of `fn`'s type and name. A wrapper owns its state (one cache, queue, lock or
 * buffer per wrapper, whatever `this` it is called with), passes `this` to `fn` unchanged and is settled by
 * `TsFoundation.dispose(wrapper)`. Wrappers nest like stacked decorators, the outer one being the upper decorator.
 * An `AbortSignal` among the arguments cancels a call as it does for `Method`, and each takes the same `scope` option;
 * `scope.Fn` holds the same wrappers with the scope passed to each. `Fn.compose(a, b, fn)` applies a stack of wrappers
 * in one call, the first outermost.
 *
 * @example
 *
 * ```ts
 * import { Fn } from '@ts-foundation/core'
 *
 * const fetchUser = Fn.TryCatch({ logging: true })(
 *   Fn.Retry({ count: 3 })(
 *     async (id: string): Promise<User> => { … },
 *   ),
 * )
 *
 * class Analytics {
 *
 *   send = Fn.BulkEmitter<Event>({ amount: 100 })(
 *     async (events: Event[]): Promise<void> => { … },
 *   )
 *
 * }
 * ```
 */
export const Fn: Readonly<FnDecorators> = Object.freeze({
  Broadcast: BroadcastFn,
  BroadcastListener: BroadcastListenerFn,
  BulkEmitter: BulkEmitterFn,
  compose,
  Delay: DelayFn,
  HashTable: HashTableFn,
  Instance: InstanceFn,
  Once: OnceFn,
  Retry: RetryFn,
  Single: SingleFn,
  Throttle: ThrottleFn,
  Timeout: TimeoutFn,
  TryCatch: TryCatchFn,
})
