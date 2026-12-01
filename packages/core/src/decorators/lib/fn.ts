import { ArgsFn } from './args'
import { BroadcastFn, BroadcastListenerFn } from './broadcast'
import { BulkFn } from './bulk'
import { compose } from './compose'
import { ConcurrencyFn } from './concurrency'
import { CronFn } from './cron'
import { DelayFn } from './delay'
import { FilterFn } from './filter'
import { forget } from './forget'
import { HashTableFn } from './hash-table'
import { InstanceFn } from './instance'
import { IntervalFn } from './interval'
import { OnceFn } from './once'
import { RetryFn } from './retry'
import { ReturnFn } from './return'
import { SingleFn } from './single'
import { ThrottleFn } from './throttle'
import { TimeoutFn } from './timeout'
import { TraceFn } from './trace'
import { TryCatchFn } from './try-catch'

type FnDecorators = {
  Args: typeof ArgsFn
  Broadcast: typeof BroadcastFn
  BroadcastListener: typeof BroadcastListenerFn
  Bulk: typeof BulkFn
  compose: typeof compose
  Concurrency: typeof ConcurrencyFn
  Cron: typeof CronFn
  Delay: typeof DelayFn
  Filter: typeof FilterFn
  forget: typeof forget
  HashTable: typeof HashTableFn
  Instance: typeof InstanceFn
  Interval: typeof IntervalFn
  Once: typeof OnceFn
  Retry: typeof RetryFn
  Return: typeof ReturnFn
  Single: typeof SingleFn
  Throttle: typeof ThrottleFn
  Timeout: typeof TimeoutFn
  Trace: typeof TraceFn
  TryCatch: typeof TryCatchFn
}

/**
 * @description The `Method` decorators for plain functions: `Fn.Retry(args)(fn)` takes the args of
 * `Method.Retry` and returns a wrapper of `fn`'s type and name. A wrapper owns its state (one cache, queue, lock or
 * buffer per wrapper, whatever `this` it is called with), passes `this` to `fn` unchanged and is settled by
 * `TsFoundation.dispose(wrapper)`. Wrappers nest like stacked decorators, the outer one being the upper decorator.
 * An `AbortSignal` among the arguments cancels a call as it does for `Method`, and each takes the same `scope` option;
 * `scope.Fn` holds the same wrappers with the scope passed to each. `Fn.compose(a, b, fn)` applies a stack of wrappers
 * in one call, the first outermost. `Fn.forget` is `Method.forget`: a `shared` key or a `name` names the cache
 * whichever form declared it.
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
 *   send = Fn.Bulk<Event>({ amount: 100 })(
 *     async (events: Event[]): Promise<void> => { … },
 *   )
 *
 * }
 * ```
 */
export const Fn: Readonly<FnDecorators> = Object.freeze({
  Args: ArgsFn,
  Broadcast: BroadcastFn,
  BroadcastListener: BroadcastListenerFn,
  Bulk: BulkFn,
  compose,
  Concurrency: ConcurrencyFn,
  Cron: CronFn,
  Delay: DelayFn,
  Filter: FilterFn,
  forget,
  HashTable: HashTableFn,
  Instance: InstanceFn,
  Interval: IntervalFn,
  Once: OnceFn,
  Retry: RetryFn,
  Return: ReturnFn,
  Single: SingleFn,
  Throttle: ThrottleFn,
  Timeout: TimeoutFn,
  Trace: TraceFn,
  TryCatch: TryCatchFn,
})
