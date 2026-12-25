import { ArgsFn } from './args'
import { BroadcastFn, BroadcastListenerFn } from './broadcast'
import { BulkFn } from './bulk'
import { compose } from './compose'
import { ConcurrencyFn } from './concurrency'
import { CronFn } from './cron'
import { DedupeFn } from './dedupe'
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
import { SplitFn } from './split'
import { TapFn } from './tap'
import { ThrottleFn } from './throttle'
import { TimeoutFn } from './timeout'
import { TraceFn } from './trace'
import { TryCatchFn } from './try-catch'

type FnDecorators = {

  /**
   * @description The function form of `Method.Args`: `Fn.Args(args)(fn)` returns a wrapper of `fn`'s type. See
   * {@link ArgsFn}.
   */
  Args: typeof ArgsFn

  /**
   * @description The function form of `Method.Broadcast`: `Fn.Broadcast(args)(fn)` returns a wrapper of `fn`'s type.
   * See {@link BroadcastFn}.
   */
  Broadcast: typeof BroadcastFn

  /**
   * @description The function form of `Method.BroadcastListener`: `Fn.BroadcastListener(args)(fn)` returns a wrapper of
   * `fn`'s type and name, and `fn` listens until `TsFoundation.dispose(wrapper)`. See {@link BroadcastListenerFn}.
   */
  BroadcastListener: typeof BroadcastListenerFn

  /**
   * @description The function form of `Method.Bulk`: `Fn.Bulk(args)(fn)` returns a wrapper of `fn`'s type that owns its
   * state. See {@link BulkFn}.
   */
  Bulk: typeof BulkFn

  /**
   * @description Applies a stack of wrappers to `fn` in one call, the first outermost: `Fn.compose(a, b, fn)` is
   * `a(b(fn))`. See {@link compose}.
   */
  compose: typeof compose

  /**
   * @description The function form of `Method.Concurrency`: `Fn.Concurrency(args)(fn)` returns a wrapper of `fn`'s type
   * that owns its state. See {@link ConcurrencyFn}.
   */
  Concurrency: typeof ConcurrencyFn

  /**
   * @description The function form of `Method.Cron`: `Fn.Cron(args)(fn)` returns a wrapper of `fn`'s type and name, and
   * `fn` runs at the times of `at` until `TsFoundation.dispose(wrapper)`. See {@link CronFn}.
   */
  Cron: typeof CronFn

  /**
   * @description The function form of `Method.Dedupe`: `Fn.Dedupe(args)(fn)` returns a wrapper of `fn`'s type that
   * owns its keys. See {@link DedupeFn}.
   */
  Dedupe: typeof DedupeFn

  /**
   * @description The function form of `Method.Delay`: `Fn.Delay(args)(fn)` returns a wrapper of `fn`'s type that owns
   * its state. See {@link DelayFn}.
   */
  Delay: typeof DelayFn

  /**
   * @description The function form of `Method.Filter`: `Fn.Filter(args)(fn)` returns a wrapper of `fn`'s type. See
   * {@link FilterFn}.
   */
  Filter: typeof FilterFn

  /**
   * @description Drops a cached result of a shared `Instance` or `HashTable` before its `ttl_ms`, in every process. See
   * {@link forget}.
   */
  forget: typeof forget

  /**
   * @description The function form of `Method.HashTable`: `Fn.HashTable(args)(fn)` returns a wrapper of `fn`'s type
   * that owns its state. See {@link HashTableFn}.
   */
  HashTable: typeof HashTableFn

  /**
   * @description The function form of `Method.Instance`: `Fn.Instance(args)(fn)` returns a wrapper of `fn`'s type that
   * owns its state. See {@link InstanceFn}.
   */
  Instance: typeof InstanceFn

  /**
   * @description The function form of `Method.Interval`: `Fn.Interval(args)(fn)` returns a wrapper of `fn`'s type and
   * name, and `fn` runs every `every_ms` until `TsFoundation.dispose(wrapper)`. See {@link IntervalFn}.
   */
  Interval: typeof IntervalFn

  /**
   * @description The function form of `Method.Once`: `Fn.Once(args)(fn)` returns a wrapper of `fn`'s type that owns its
   * state. See {@link OnceFn}.
   */
  Once: typeof OnceFn

  /**
   * @description The function form of `Method.Retry`: `Fn.Retry(args)(fn)` returns a wrapper of `fn`'s type that owns
   * its state. See {@link RetryFn}.
   */
  Retry: typeof RetryFn

  /**
   * @description The function form of `Method.Return`: `Fn.Return(args)(fn)` returns a wrapper of `fn`'s type. See
   * {@link ReturnFn}.
   */
  Return: typeof ReturnFn

  /**
   * @description The function form of `Method.Single`: `Fn.Single(args)(fn)` returns a wrapper of `fn`'s type that owns
   * its state. See {@link SingleFn}.
   */
  Single: typeof SingleFn

  /**
   * @description The function form of `Method.Split`: `Fn.Split(args)(fn)` returns a wrapper of `fn`'s type. See
   * {@link SplitFn}.
   */
  Split: typeof SplitFn

  /**
   * @description The function form of `Method.Tap`: `Fn.Tap(args)(fn)` returns a wrapper of `fn`'s type. See
   * {@link TapFn}.
   */
  Tap: typeof TapFn

  /**
   * @description The function form of `Method.Throttle`: `Fn.Throttle(args)(fn)` returns a wrapper of `fn`'s type that
   * owns its state. See {@link ThrottleFn}.
   */
  Throttle: typeof ThrottleFn

  /**
   * @description The function form of `Method.Timeout`: `Fn.Timeout(args)(fn)` returns a wrapper of `fn`'s type. See
   * {@link TimeoutFn}.
   */
  Timeout: typeof TimeoutFn

  /**
   * @description The function form of `Method.Trace`: `Fn.Trace(args)(fn)` returns a wrapper of `fn`'s type, its spans
   * named after the function. See {@link TraceFn}.
   */
  Trace: typeof TraceFn

  /**
   * @description The function form of `Method.TryCatch`: `Fn.TryCatch(args)(fn)` returns a wrapper of `fn`'s type that
   * owns its state. See {@link TryCatchFn}.
   */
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
  Dedupe: DedupeFn,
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
  Split: SplitFn,
  Tap: TapFn,
  Throttle: ThrottleFn,
  Timeout: TimeoutFn,
  Trace: TraceFn,
  TryCatch: TryCatchFn,
})
