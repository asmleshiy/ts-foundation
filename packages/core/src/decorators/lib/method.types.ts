import { Issue, IssueTransformer, ValidationArgs } from '../../exceptions'
import { TsFoundationScope } from '../../lifecycle/lib/scope'
import { TelemetryAttributes } from '../../lifecycle/lib/types'
import { Combine } from '../../types'

import { BroadcastChannel } from './channel'

/**
 * @description Any method.
 */
export type AnyMethod = (...args: any[]) => unknown

/**
 * @description A method returning a promise.
 */
export type AsyncMethod = (...args: any[]) => Promise<unknown>

/**
 * @description A method decorator usable in both forms: the legacy one (`experimentalDecorators`) and the
 * standard one. `M` is the kind of method it accepts.
 */
export interface TypedMethodDecorator<M extends (...args: any[]) => unknown> {
  <F extends M>(target: object, key: string | symbol, descriptor: TypedPropertyDescriptor<F>): TypedPropertyDescriptor<F>
  <This, F extends M>(method: F, context: ClassMethodDecoratorContext<This, F>): F
}

/**
 * @description Rejects a method whose promise cannot resolve to `undefined`.
 */
export type Skippable<F extends AsyncMethod> = undefined extends Awaited<ReturnType<F>>
  ? unknown
  : { 'a skipped call resolves to undefined: return Promise<T | undefined>, or pass { error: true }': never }

/**
 * @description `Method.Single()` without `error: true`: the method's promise must be able to resolve to
 * `undefined`, the result of a skipped call, and `by` must take the method's arguments.
 */
export interface SingleDecorator<P extends unknown[] = unknown[]> {
  <F extends AsyncMethod>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<F> & Groupable<F, P> & Skippable<F>,
  ): TypedPropertyDescriptor<F>
  <This, F extends AsyncMethod>(
    method: F & Groupable<F, P> & Skippable<F>,
    context: ClassMethodDecoratorContext<This, F>,
  ): F
}

export type SingleArgs = {

  /**
   * `true` throws `OperationAbortedIssue` on a skipped call instead of resolving to `undefined`.
   *
   * @default false
   */
  error: boolean

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope
}

/**
 * @description `SingleArgs` with `by`: one run at a time per instance and group.
 */
export type SingleByArgs<P extends unknown[]> = {

  /**
   * The group of a call, one run at a time per value: takes the method's arguments and returns a string.
   */
  by: By<P>

  /**
   * `true` throws `OperationAbortedIssue` on a skipped call instead of resolving to `undefined`.
   *
   * @default false
   */
  error?: false

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope
}

/**
 * @description `Method.Single({ error: true })`: a skipped call throws, so any async method is accepted.
 */
export type SingleErrorArgs<P extends unknown[] = unknown[]> = {

  /**
   * The group of a call, one run at a time per value: takes the method's arguments and returns a string.
   */
  by?: By<P>

  /**
   * `true` throws `OperationAbortedIssue` on a skipped call instead of resolving to `undefined`.
   *
   * @default false
   */
  error: true

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope
}

/**
 * @description Shared mode of `Single`: one run at a time across every instance in every process, through a
 * lease on the `LockStore` key `{ name: shared }`, renewed while the method runs, in the `LockStore` set with
 * `TsFoundation.setStore`, read at call time. A skipped call resolves to `undefined`.
 */
export type SharedSingleArgs<P extends unknown[] = unknown[]> = {

  /**
   * The group of a call, one run at a time per value: takes the method's arguments and returns a string.
   */
  by?: By<P>

  /**
   * `true` throws `OperationAbortedIssue` on a skipped call instead of resolving to `undefined`.
   *
   * @default false
   */
  error?: false

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * The `LockStore` key one run at a time holds across every process; with `by`, `{ name: shared, id: <group> }`.
   */
  shared: string

  /**
   * How long the lease lasts without a renewal, in milliseconds; renewed every `ttl_ms / 3` while the method runs.
   *
   * @default 30_000
   */
  ttl_ms?: number
}

/**
 * @description `SharedSingleArgs` with `error: true`: a skipped call throws, so any async method is accepted.
 */
export type SharedSingleErrorArgs<P extends unknown[] = unknown[]> = {

  /**
   * The group of a call, one run at a time per value: takes the method's arguments and returns a string.
   */
  by?: By<P>

  /**
   * `true` throws `OperationAbortedIssue` on a skipped call instead of resolving to `undefined`.
   *
   * @default false
   */
  error: true

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * The `LockStore` key one run at a time holds across every process; with `by`, `{ name: shared, id: <group> }`.
   */
  shared: string

  /**
   * How long the lease lasts without a renewal, in milliseconds; renewed every `ttl_ms / 3` while the method runs.
   *
   * @default 30_000
   */
  ttl_ms?: number
}

/**
 * @description `Method.Delay`: a wait before each call, fixed or a random time in a range.
 */
export type DelayArgs = {

  /**
   * The wait before each call, in milliseconds; with `max_delay_ms`, the shortest wait. Below `0` counts as `0`.
   *
   * @default 0
   */
  delay_ms: number

  /**
   * The longest wait, in milliseconds: each call waits a uniform random time between `delay_ms` and it, so callers
   * released together do not run together. Below `delay_ms` throws `TypeFailure`.
   */
  max_delay_ms?: number

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope
}

export type BroadcastArgs<T> = {

  /**
   * The channel each resolved result is published on, from `Broadcast.channel`.
   */
  channel: BroadcastChannel<T>

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope
}

export type BroadcastListenerArgs<T> = {

  /**
   * The channel whose messages the method is called with, from `Broadcast.channel`.
   */
  channel: BroadcastChannel<T>

  /**
   * How many of the group's messages the listener handles at once in this process, each acknowledged once its own
   * call settles: so many members of the group, per instance for an instance method. With `group` only; the method
   * is called concurrently, so it must be safe to.
   * @default 1
   */
  concurrency?: number

  /**
   * The group of processes sharing the messages: one of them gets each message, at least once, and messages
   * published while none listens wait for the next one. Without it, every listening process gets each message
   * published while it listens, at most once.
   */
  group?: string

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope
}

/**
 * @description A method `Method.Broadcast` takes: async, resolving to the channel's message type.
 */
export type BroadcastMethod<T> = (...args: any[]) => Promise<T>

/**
 * @description A method `Method.BroadcastListener` takes: called with the channel's message.
 */
export type ListenerMethod<T> = (message: T) => unknown

/**
 * @description `Method.Interval` args.
 */
export type IntervalArgs = {

  /**
   * The time between a run settling and the next one starting, in milliseconds; positive.
   */
  every_ms: number

  /**
   * `true` runs the method at once, the next run coming `every_ms` after it settles.
   *
   * @default false
   */
  immediate?: boolean

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * The `LockStore` key that lets one process run each time, held for `every_ms`.
   */
  shared?: string
}

/**
 * @description A method `Method.Interval` takes: callable with an `AbortSignal` as its sole argument.
 */
export type IntervalMethod = (signal: AbortSignal) => unknown

/**
 * @description `Method.Cron` args.
 */
/**
 * @description One or more five-field cron expressions, one timeline: the next run is the earliest match of any.
 */
export type CronAt = string | readonly string[]

/**
 * @description What a function `at` of `Method.Cron` may return with its time zone: one zone for every expression.
 */
export type CronSchedule = {

  /**
   * The expressions, as `at` takes them; an empty list pauses the method.
   */
  at: CronAt

  /**
   * The IANA time zone every expression is read in; the `tz` option's when left out.
   */
  tz?: string
}

type CronBaseArgs = {

  /**
   * When the method runs: a five-field cron expression, minute, hour, day of month, month and day of week, read in
   * `tz`, such as `'0 9 * * MON-FRI'`; a list of them, one timeline running at the earliest match of any; or a
   * function returning either, or a `CronSchedule`, read when the method starts and at least once a minute after,
   * so a schedule from config or a flag changes without a restart, an empty list pausing it.
   */
  at: CronAt | (() => CronAt | CronSchedule)

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * The IANA time zone `at` is read in, such as `'Europe/Kyiv'` or `'UTC'`; the process's own when left out.
   */
  tz?: string
}

/**
 * @description `Method.Cron` args: `catch_up_ms` takes `shared`, the key its record of the last match lives under.
 */
export type CronArgs = Combine<
  & CronBaseArgs
  & (
    | {

      /**
       * How old a missed match may be and still run, in milliseconds: the latest match passed since the last one
       * any process took runs once, at once, when within it; an older one is recorded as `missed`. The last match
       * taken is kept in the scope's `CacheStore`; without one, nothing is caught up.
       */
      catch_up_ms: number

      /**
       * The `LockStore` key that lets one process run each match, held per match for a minute, and the
       * `CacheStore` key of the last match taken.
       */
      shared: string
    }
    | {

      /**
       * Takes `shared`: without it, nothing is caught up.
       */
      catch_up_ms?: undefined

      /**
       * The `LockStore` key that lets one process run each match, held per match for a minute.
       */
      shared?: string
    }
  )
>

export type TimeoutArgs = {

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * How long a call may take before it rejects with `OperationTimedOutIssue`, in milliseconds; positive.
   */
  timeout_ms: number
}

/**
 * @description Puts a call in a group of its own: takes the method's arguments as the caller passed them and
 * returns the group's name.
 */
export type By<P extends unknown[]> = (...params: P) => string

/**
 * @description Rejects a method whose arguments `by` cannot take.
 */
export type Groupable<F extends AnyMethod, P extends unknown[]> = [(...params: P) => unknown] extends [
  (...params: Parameters<F>) => unknown
]
  ? unknown
  : { 'by must take the arguments of the method': never }

/**
 * @description A decorator taking `by`: a method of the kind `M` (async by default) whose arguments `by` takes.
 */
export interface GroupedDecorator<P extends unknown[], M extends AnyMethod = AsyncMethod> {
  <F extends M>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<F> & Groupable<F, P>,
  ): TypedPropertyDescriptor<F>
  <This, F extends M>(method: F & Groupable<F, P>, context: ClassMethodDecoratorContext<This, F>): F
}

export type ThrottleArgs = {

  /**
   * Calls started in any `per_ms` window.
   *
   * @default 100
   */
  limit: number

  /**
   * The window's length, in milliseconds.
   *
   * @default 1_000
   */
  per_ms: number

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * How long a call over the limit waits in the queue, in milliseconds, before it throws `OperationThrottledIssue`;
   * `0` throws at once when the window is full.
   *
   * @default 500
   */
  timeout_ms: number
}

/**
 * @description `ThrottleArgs` with `by`: a window and a queue per group.
 */
export type ThrottleByArgs<P extends unknown[]> = {

  /**
   * The group of a call, a window and a queue per value: takes the method's arguments and returns a string.
   */
  by: By<P>

  /**
   * Calls started in any `per_ms` window.
   *
   * @default 100
   */
  limit?: number

  /**
   * The window's length, in milliseconds.
   *
   * @default 1_000
   */
  per_ms?: number

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * How long a call over the limit waits in the queue, in milliseconds, before it throws `OperationThrottledIssue`;
   * `0` throws at once when the window is full.
   *
   * @default 500
   */
  timeout_ms?: number
}

/**
 * @description Shared mode of `Throttle`: starts are counted in a `RateStore` under the `shared` key, so
 * `limit` per `per_ms` holds across every process; each process must pass the same `limit` and `per_ms` for
 * one key. The `RateStore` is the one set with `TsFoundation.setStore`, read at call time.
 */
export type SharedThrottleArgs<P extends unknown[] = unknown[]> = {

  /**
   * The group of a call, a window and a queue per value: takes the method's arguments and returns a string.
   */
  by?: By<P>

  /**
   * Calls started in any `per_ms` window.
   *
   * @default 100
   */
  limit?: number

  /**
   * The window's length, in milliseconds.
   *
   * @default 1_000
   */
  per_ms?: number

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * The `RateStore` key counting starts across every process; with `by`, `{ name: shared, id: <group> }`.
   */
  shared: string

  /**
   * How long a call over the limit waits in the queue, in milliseconds, before it throws `OperationThrottledIssue`;
   * `0` throws at once when the window is full.
   *
   * @default 500
   */
  timeout_ms?: number
}

/**
 * @description `Method.Concurrency` args.
 */
export type ConcurrencyArgs<P extends unknown[] = unknown[]> = {

  /**
   * The group of a call, `limit` slots per value: takes the method's arguments and returns a string.
   */
  by?: By<P>

  /**
   * Calls running at once.
   */
  limit: number

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * How long a call waits for a slot, in milliseconds, before it throws `OperationThrottledIssue`; `0` throws at
   * once when no slot is free. Unlimited when left out.
   */
  timeout_ms?: number
}

/**
 * @description An error class with a public constructor, matched with `instanceof`; for the base classes
 * `Issue` and `Failure`, use `if: isIssue` / `if: isFailure`.
 */
export type ErrorClass = abstract new (...args: any[]) => Error

export type RetryArgs = {

  /**
   * Retries after the first attempt: `count + 1` attempts at most.
   *
   * @default 3
   */
  count: number

  /**
   * The wait between attempts, in milliseconds; with `exponential`, the wait of the first retry.
   *
   * @default 1_000
   */
  delay_ms: number

  /**
   * `true` doubles the wait on each retry, with full jitter.
   *
   * @default false
   */
  exponential: boolean

  /**
   * Retries only the errors the predicate accepts; not with `where` or `where_not`.
   */
  if: (e: unknown) => boolean

  /**
   * The longest wait of an `exponential` retry, in milliseconds.
   *
   * @default Infinity
   */
  max_delay_ms: number

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * Retries only errors of the listed classes; not with `if` or `where_not`.
   */
  where: readonly ErrorClass[]

  /**
   * Retries every error but those of the listed classes; not with `if` or `where`.
   */
  where_not: readonly ErrorClass[]
}

/**
 * @description One filter at most, choosing the errors `Method.Retry` retries and a `Method.TryCatch` level reports:
 * `where` only errors of the listed classes, `where_not` all but them, `if` the errors the predicate accepts (such as
 * `isFailure`, which also matches errors from another copy of the package); every error when none is set.
 */
export type ErrorFilter =
  | { if?: never, where?: readonly ErrorClass[], where_not?: never }
  | { if?: never, where?: never, where_not?: readonly ErrorClass[] }
  | { if?: (e: unknown) => boolean, where?: never, where_not?: never }

/**
 * @description `Method.Once()` args: only the scope, as `Once` reads no store.
 */
export type OnceArgs = {

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope
}

/**
 * @description Keeps local-mode args from taking `shared`, so args holding it, even through a variable, resolve to
 * the shared overload and its checks.
 */
export type NotShared = {

  /**
   * A shared mode's key; this mode takes none.
   */
  shared?: never
}

export type InstanceArgs = {

  /**
   * The name `Method.forget({ name })` clears the cache by, in this process and, over a `BusStore`, in every process;
   * one name may cover several methods.
   */
  name: string

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * How long the result stays cached, in milliseconds.
   *
   * @default Infinity
   */
  ttl_ms: number
}

/**
 * @description Turns a value into one JSON can hold (`encode`) and back (`decode`).
 */
export type Serializer<T> = {

  /**
   * Turns what `encode` gave, read back from JSON, into the value.
   */
  decode: (value: unknown) => T

  /**
   * Turns the value into one JSON can hold.
   */
  encode: (value: T) => unknown
}

/**
 * @description The `shared` of `Instance` and `HashTable`: the cache key, alone or with the `decode` and `encode` a
 * result is stored and read back through, so it keeps its type.
 */
export type SharedCacheKey<T> =
  | {

    /**
     * Turns a result read from the store back into the method's result type.
     */
    decode: (value: unknown) => T

    /**
     * Turns the method's result into a value JSON can hold, before it is stored.
     */
    encode: (value: T) => unknown

    /**
     * The `CacheStore` key of the results.
     */
    key: string
  }
  | {

    /**
     * Given with `encode` only.
     */
    decode?: never

    /**
     * Given with `decode` only.
     */
    encode?: never

    /**
     * The `CacheStore` key of the results.
     */
    key: string
  }
  | string

/**
 * @description Shared mode of `Instance` and `HashTable`: results go to a `CacheStore` under the `shared`
 * key, so every instance in every process reads them. The `CacheStore` is the one set with
 * `TsFoundation.setStore`, read at call time. `shared: { key, decode, encode }` stores a result through `encode`
 * and reads it back through `decode`, so it keeps its type.
 */
export type SharedCacheArgs<T = any> = {

  /**
   * A local cache's name; a shared cache is forgotten by `shared`.
   */
  name?: never

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * The `CacheStore` key of the result, alone or with the `decode` and `encode` it goes through.
   */
  shared: SharedCacheKey<T>

  /**
   * How long the result stays in the store, in milliseconds; positive.
   */
  ttl_ms: number
}

/**
 * @description `Method.forget` of a shared cache: the entry to drop, `{ name: shared, id }` in the scope's
 * `CacheStore`.
 */
export type ForgetSharedArgs = {

  /**
   * The entry of `HashTable({ shared, by })`: the value `by` returned for it. Without it, the `Instance({ shared })`
   * value.
   */
  id?: string

  /**
   * A local cache's name; a shared cache is forgotten by `shared`.
   */
  name?: never

  /**
   * The scope whose `CacheStore` holds the entry; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * The `shared` key of the cache, the `key` of `shared: { key, decode, encode }`.
   */
  shared: string
}

/**
 * @description `Method.forget` of a local cache: the results of every `Instance` or `HashTable` named `name` in the
 * scope.
 */
export type ForgetLocalArgs = {

  /**
   * The entry of `HashTable({ name, by })`: the value `by` returned for it. Without it, every result of the caches.
   */
  id?: string

  /**
   * The `name` of the caches.
   */
  name: string

  /**
   * The scope the caches were declared with; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * A shared cache's key; a local cache is forgotten by `name`.
   */
  shared?: never
}

/**
 * @description `Method.forget`: a shared cache by `shared`, or local caches by `name`.
 */
export type ForgetArgs = ForgetLocalArgs | ForgetSharedArgs

/**
 * @description Rejects a method whose awaited result is not the type its `decode` and `encode` work on.
 */
export type Cacheable<F extends AsyncMethod, T> = [Awaited<ReturnType<F>>] extends [T]
  ? [T] extends [Awaited<ReturnType<F>>]
    ? unknown
    : { 'shared.decode must return the awaited result type of the method': never }
  : { 'shared.encode must take the awaited result type of the method': never }

/**
 * @description `Instance` or `HashTable` with `shared`: async methods, whose result `shared.decode` and
 * `shared.encode` work on, and whose arguments `HashTable`'s `by` takes.
 */
export interface SharedCacheDecorator<T, P extends unknown[] = unknown[]> {
  <F extends AsyncMethod>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<F> & Cacheable<F, T> & Groupable<F, P>,
  ): TypedPropertyDescriptor<F>
  <This, F extends AsyncMethod>(
    method: F & Cacheable<F, T> & Groupable<F, P>,
    context: ClassMethodDecoratorContext<This, F>,
  ): F
}

/**
 * @description The function form of `SharedCacheDecorator`.
 */
export type SharedCacheFnDecorator<T, P extends unknown[] = unknown[]> = <F extends AsyncMethod>(
  fn: F & Cacheable<F, T> & Groupable<F, P>,
) => F

export type HashTableArgs = {

  /**
   * The name `Method.forget({ name })` clears the cache by, in this process and, over a `BusStore`, in every process;
   * one name may cover several methods.
   */
  name: string

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * How long a result stays cached, in milliseconds.
   *
   * @default Infinity
   */
  ttl_ms: number
}

/**
 * @description `HashTableArgs` with `by`: an entry per group instead of per arguments.
 */
export type HashTableByArgs<P extends unknown[]> = {

  /**
   * The entry of a call, named by its value instead of the arguments' key: takes the method's arguments and returns
   * a string.
   */
  by: By<P>

  /**
   * The name `Method.forget({ name })` clears the cache by, in this process and, over a `BusStore`, in every process;
   * one name may cover several methods.
   */
  name?: string

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * How long a result stays cached, in milliseconds.
   *
   * @default Infinity
   */
  ttl_ms?: number
}

/**
 * @description Shared mode of `HashTable`: `SharedCacheArgs` with `by`, results under
 * `{ name: shared, id: <group> }`.
 */
export type SharedHashTableArgs<T = any, P extends unknown[] = unknown[]> = {

  /**
   * The entry of a call, named by its value instead of the arguments' key: takes the method's arguments and returns
   * a string.
   */
  by?: By<P>

  /**
   * A local cache's name; a shared cache is forgotten by `shared`.
   */
  name?: never

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * The `CacheStore` key of the results, alone or with the `decode` and `encode` a result goes through.
   */
  shared: SharedCacheKey<T>

  /**
   * How long a result stays in the store, in milliseconds.
   */
  ttl_ms: number
}

/**
 * @description Rejects a method whose result is not `void` / `Promise<void>`.
 */
export type VoidResult<F extends AnyMethod> = [Awaited<ReturnType<F>>] extends [void]
  ? unknown
  : { 'later calls return undefined: the method must return void or Promise<void>': never }

/**
 * @description `Method.Once()`: the method must return `void` or `Promise<void>`.
 */
export interface OnceDecorator {
  <F extends AnyMethod>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<F> & VoidResult<F>,
  ): TypedPropertyDescriptor<F>
  <This, F extends AnyMethod>(method: F & VoidResult<F>, context: ClassMethodDecoratorContext<This, F>): F
}

export type BulkArgs<T> = {

  /**
   * Entries in a batch: a batch reaching it is sent at once.
   *
   * @default 100
   */
  amount: number

  /**
   * The group of an entry, batches of its own per value: takes one entry and returns a string.
   */
  by: (entry: T) => string

  /**
   * How long a batch waits after its first entry before it is sent, in milliseconds.
   *
   * @default 1_000
   */
  per_ms: number

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope
}

/**
 * @description Shared mode of `Bulk`: entries go to the `QueueStore` set with
 * `TsFoundation.setStore` under the `shared` key, and every process sends batches from it, each entry claimed for
 * `ttl_ms` while it is sent.
 */
export type SharedBulkArgs<T> = {

  /**
   * Entries a send claims, and pushes of a process that start a send at once.
   *
   * @default 100
   */
  amount?: number

  /**
   * The group of an entry, kept with it in the store and sent in batches of its own per value: takes one entry and
   * returns a string.
   */
  by?: (entry: T) => string

  /**
   * How long a process waits after its first push since its last send before it sends, in milliseconds.
   *
   * @default 1_000
   */
  per_ms?: number

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * The `QueueStore` key the entries go to.
   */
  shared: string

  /**
   * How long a send holds the entries it claimed, in milliseconds; extended while the method runs.
   *
   * @default 30_000
   */
  ttl_ms?: number
}

/**
 * @description A method sending a batch of entries.
 */
export type BulkMethod<T> = (entries: T[]) => Promise<void>

/**
 * @description `Method.Bulk()`: the method takes the entries array and returns `Promise<void>`.
 */
export interface BulkDecorator<T> {
  <F extends BulkMethod<T>>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<F> & VoidResult<F>,
  ): TypedPropertyDescriptor<F>
  <This, F extends BulkMethod<T>>(method: F & VoidResult<F>, context: ClassMethodDecoratorContext<This, F>): F
}

/**
 * @description `Method.Split` args, beside the filter (`where`, `where_not` or `if`) of the errors that fail a whole
 * batch because of its entries, so it is halved.
 */
export type SplitArgs<T> = {

  /**
   * Calls of the method per batch at most, parts and resends included; the entries not taken once it is reached are
   * rejected with the last issue of each. Twice the batch's size when left out, enough to isolate every entry.
   */
  max_calls?: number

  /**
   * Takes the entries that keep failing, each group with the issue they failed with, once they are known; the call
   * then resolves. A rejection of it is thrown once the batch is done. Without it, the call rejects with a
   * `BulkFailure` of the rejected entries.
   */
  rejected?: (entries: T[], issue: Issue) => unknown

  /**
   * The issues, in a `BulkFailure`, of the entries sent again, together, in a call of their own; the other failed
   * entries are rejected. None when left out.
   */
  retry?: ErrorFilter

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope
}

/**
 * @description `Method.Split()`: the method takes the entries array and returns `Promise<void>`.
 */
export type SplitDecorator<T> = BulkDecorator<T>

type TapEntryOf<K extends string, D> = {

  /**
   * One per call, the same on its `in` entry and its `out` or `error` one: what pairs them, and, with `kind`, what a
   * listener receiving an entry more than once dedupes on.
   */
  call_id: string

  /**
   * What the pick of `kind` returned.
   */
  data: D

  /**
   * Which pick made it: `in` before the call, `out` once it resolved, `error` once it rejected.
   */
  kind: K

  /**
   * The method's name, the function's for `Fn.Tap`.
   */
  method: string

  /**
   * The class of the call, as an issue names it; `unknown` for `Fn.Tap`.
   */
  sender: string
}

/**
 * @description An entry `Method.Tap` sends: the data a pick returned, with the call it comes from. A union on `kind`.
 */
export type TapEntry<In = unknown, Out = unknown, Err = unknown> =
  | TapEntryOf<'error', Err>
  | TapEntryOf<'in', In>
  | TapEntryOf<'out', Out>

/**
 * @description What a pick returns: its entry's data or `undefined`; anything when the data's type is left out
 * (`never`), as with the arguments' types named and the entry's not.
 */
type Picked<T> = [T] extends [never] ? unknown : T | undefined

type TapPicks<PIn extends unknown[], POut extends unknown[], PErr extends unknown[], R, In, Out, Err> = {

  /**
   * Waits for each entry to be handed over: the method runs once the `in` entry is, the call settles once the `out`
   * or `error` one is. Off, the entries are sent in the background, adding no latency, and `TsFoundation.dispose`
   * waits for those in flight. A failing entry never fails the call either way.
   * @default false
   */
  await?: boolean

  /**
   * Picks the `error` entry's data once the method rejects, from the issue (an error that is not one as a
   * `RuntimeFailure`) and the call's arguments; `undefined` sends nothing. Nothing for a canceled call.
   */
  error?: (issue: Issue, ...params: PErr) => Picked<Err>

  /**
   * Picks the `in` entry's data before the method runs, from the call's arguments; `undefined` sends nothing.
   */
  in?: (...params: PIn) => Picked<In>

  /**
   * Picks the `out` entry's data once the method resolves, from its result and the call's arguments; `undefined`
   * sends nothing.
   */
  out?: (result: R, ...params: POut) => Picked<Out>

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope
}

/**
 * @description Rejects a channel whose messages cannot hold the entries the picks make.
 */
type Publishable<E, M> = [E] extends [M] ? unknown : { 'the channel must take the entries the picks make': never }

type TapChannel<In, Out, Err, M> = {

  /**
   * The channel each entry is published on, through the scope's bus store, as `Method.Broadcast` publishes. Its
   * messages hold at least the entries the picks make.
   */
  channel: BroadcastChannel<M> & Publishable<TapEntry<NoInfer<In>, NoInfer<Out>, NoInfer<Err>>, M>
  sink?: never
}

type TapSink<In, Out, Err> = {
  channel?: never

  /**
   * Takes each entry, for anything but a channel: a logger, a batched writer, a metric.
   */
  sink: (entry: TapEntry<NoInfer<In>, NoInfer<Out>, NoInfer<Err>>) => unknown
}

/**
 * @description `Method.Tap` args: at least one pick of `in`, `out` and `error`, and either `channel` or `sink`. Each pick
 * has arguments of its own, `PIn`, `POut` and `PErr`, so a pick of fewer arguments does not narrow the others'.
 */
export type TapArgs<PIn extends unknown[], POut extends unknown[], PErr extends unknown[], R, In, Out, Err, M = unknown> =
  & TapPicks<PIn, POut, PErr, R, In, Out, Err>
  & (TapChannel<In, Out, Err, M> | TapSink<In, Out, Err>)

/**
 * @description Rejects a method whose arguments the picks cannot take, or whose awaited result `out` cannot take.
 */
export type Tappable<F extends AnyMethod, PIn extends unknown[], POut extends unknown[], PErr extends unknown[], R> = [
  (...params: PIn) => unknown,
  (...params: POut) => unknown,
  (...params: PErr) => unknown
] extends [
  (...params: Parameters<F>) => unknown,
  (...params: Parameters<F>) => unknown,
  (...params: Parameters<F>) => unknown
]
  ? [Awaited<ReturnType<F>>] extends [R]
    ? unknown
    : { 'out must take the awaited result type of the method': never }
  : { 'in, out and error must take the arguments of the method': never }

/**
 * @description `Method.Tap()`: an async method, whose arguments the picks take and whose awaited result `out` takes.
 */
export interface TapDecorator<PIn extends unknown[], POut extends unknown[], PErr extends unknown[], R> {
  <F extends AsyncMethod>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<F> & Tappable<F, PIn, POut, PErr, R>,
  ): TypedPropertyDescriptor<F>
  <This, F extends AsyncMethod>(
    method: F & Tappable<F, PIn, POut, PErr, R>,
    context: ClassMethodDecoratorContext<This, F>,
  ): F
}

/**
 * @description What `Method.TryCatch` reports: the levels, each matching the issues of its filter (`true` or an empty
 * filter: every issue), and `args`, picking what of the arguments goes into the report. One issue gives one report:
 * the levels are tried from `debug` up, `debug`, `info`, `warn`, `error`, and the first that matches reports, so a
 * level takes the issues the levels below leave out; one matching none is neither reported nor marked as reported. A
 * level taking every issue cannot sit below a level that is set. Without a level, every issue is reported at `error`,
 * as with `logging: true`.
 */
export type TryCatchLogging<P extends unknown[] = unknown[]> = {

  /**
   * Picks what of the arguments goes into the report's `args`; runs only on a report, and one that throws gives a
   * report without it. It never changes the issue.
   */
  args?: (...params: P) => object | undefined

  /**
   * The issues reported at `debug`, tried first: `true` for every one, else a filter.
   */
  debug?: true | ErrorFilter

  /**
   * The issues reported at `error`, those no level below takes: `true` for every one, else a filter.
   */
  error?: true | ErrorFilter

  /**
   * The issues reported at `info`, those `debug` does not take: `true` for every one, else a filter.
   */
  info?: true | ErrorFilter

  /**
   * The issues reported at `warn`, those no level below takes: `true` for every one, else a filter.
   */
  warn?: true | ErrorFilter
}

/**
 * @description `Method.TryCatch` args.
 */
export type TryCatchArgs<P extends unknown[], T> = {

  /**
   * Reports the issue to the scope's logger: `true` meaning `{ error: true }`, else the levels and `args`. Not
   * reported when left out.
   */
  logging?: true | TryCatchLogging<P>

  /**
   * Turns the issue into the call's result, or throws its own; without it, the issue is thrown as is, so a resolver
   * that only rethrows, such as `Resolve.throwIssue`, is not needed. It takes the issue, then the call's arguments as
   * the method received them.
   */
  resolve?: (e: Issue, ...params: P) => T

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * Turn an error into an issue of the library, in order, before the scope's transformers; the first issue returned
   * wins. Each takes the error and `{ method, params, sender }`, `params` the call's arguments as the method received
   * them.
   */
  transform?: readonly IssueTransformer<P>[]
}

/**
 * @description Rejects a method whose arguments `logging.args`, `resolve` or `transform` cannot take, or whose result
 * `resolve` cannot give (the awaited result for a method returning a promise).
 */
export type Catchable<F extends AnyMethod, P extends unknown[], T> = [(...params: P) => unknown] extends [
  (...params: Parameters<F>) => unknown
]
  ? ReturnType<F> extends PromiseLike<unknown>
    ? [Awaited<T>] extends [Awaited<ReturnType<F>>]
      ? unknown
      : { 'resolve must return the awaited result type of the method': never }
    : [T] extends [ReturnType<F>]
      ? unknown
      : { 'resolve must return the result type of the method': never }
  : { 'logging.args, resolve and transform must take the arguments of the method': never }

/**
 * @description `Method.TryCatch()`: `logging.args`, `resolve` and `transform` take the method's arguments and `resolve`
 * returns its result type.
 */
export interface TryCatchDecorator<P extends unknown[], T> {
  <F extends AnyMethod>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<F> & Catchable<F, P, T>,
  ): TypedPropertyDescriptor<F>
  <This, F extends AnyMethod>(method: F & Catchable<F, P, T>, context: ClassMethodDecoratorContext<This, F>): F
}

/**
 * @description `Method.Trace` args.
 */
export type TraceArgs<P extends unknown[]> = {

  /**
   * Picks the span's attributes from the method's arguments; one that throws adds none.
   */
  attributes?: (...params: P) => TelemetryAttributes

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope
}

/**
 * @description Rejects a method whose arguments `attributes` cannot take.
 */
export type Traceable<F extends AnyMethod, P extends unknown[]> = [(...params: P) => unknown] extends [
  (...params: Parameters<F>) => unknown
]
  ? unknown
  : { 'attributes must take the arguments of the method': never }

/**
 * @description `Method.Trace()`: `attributes` takes the method's arguments.
 */
export interface TraceDecorator<P extends unknown[]> {
  <F extends AnyMethod>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<F> & Traceable<F, P>,
  ): TypedPropertyDescriptor<F>
  <This, F extends AnyMethod>(method: F & Traceable<F, P>, context: ClassMethodDecoratorContext<This, F>): F
}

type DedupeBaseArgs = {

  /**
   * `true` rejects a skipped call with `OperationAbortedIssue` instead of resolving to `undefined`.
   * @default false
   */
  error?: boolean

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * How long a key counts as seen, in milliseconds, from the moment a call takes it; positive.
   */
  ttl_ms: number
}

type DedupeStoreArgs =
  | {

    /**
     * Local mode only: the most keys held at once, the oldest evicted first; no cap when left out.
     */
    max_keys?: number

    /**
     * Takes `max_keys` only without it.
     */
    shared?: undefined
  }
  | {

    /**
     * Takes `shared` only without it.
     */
    max_keys?: undefined

    /**
     * The `LockStore` key the seen keys live under, `{ name: shared, id: 'dedupe:<key>' }`, so the window holds
     * across processes.
     */
    shared: string
  }

/**
 * @description `Method.Dedupe` args deduping a whole call: `key` takes the method's arguments.
 */
export type DedupeKeyArgs<P extends unknown[] = unknown[]> = Combine<
  & DedupeBaseArgs
  & DedupeStoreArgs
  & {

    /**
     * Takes `key` only without it.
     */
    entries?: undefined

    /**
     * The call's key: takes the method's arguments and returns a non-empty string. A call whose key was taken within
     * `ttl_ms` is skipped.
     */
    key: (...params: P) => string
  }
>

/**
 * @description `Method.Dedupe` args deduping the entries of the first parameter, an array: `entries` takes one entry.
 */
export type DedupeEntriesArgs<E = unknown> = Combine<
  & DedupeBaseArgs
  & DedupeStoreArgs
  & {

    /**
     * Each entry's key: takes one entry of the first parameter and returns a non-empty string. The method gets the
     * entries whose key was not taken within `ttl_ms`.
     */
    entries: (entry: E) => string

    /**
     * Takes `entries` only without it.
     */
    key?: undefined
  }
>

/**
 * @description `Method.Dedupe` args: `key` for a whole call or `entries` for the entries of a batch.
 */
export type DedupeArgs = DedupeKeyArgs | DedupeEntriesArgs

/**
 * @description What a `Dedupe` checks on the method: the arguments `key` takes or the entry `entries` takes, and
 * whether a skipped call rejects.
 */
export type DedupeCheck =
  | {
    by: 'entries'
    entry: unknown
    error: boolean
  }
  | {
    by: 'key'
    error: boolean
    params: unknown[]
  }

type DedupeTakes<F extends AsyncMethod, C extends DedupeCheck> = C extends { by: 'key'; params: infer P extends unknown[] }
  ? [(...params: P) => unknown] extends [(...params: Parameters<F>) => unknown]
    ? unknown
    : { 'key must take the arguments of the method': never }
  : C extends { entry: infer E }
    ? Parameters<F> extends [infer A, ...unknown[]]
      ? [A] extends [readonly E[]]
        ? [E[]] extends [A]
          ? unknown
          : { 'the first parameter must take an array of the entries entries reads': never }
        : { 'entries must take the items of the first parameter, an array': never }
      : { 'entries needs a method whose first parameter is an array': never }
    : unknown

/**
 * @description An async method `Dedupe` can wrap: what `key` or `entries` takes matches it, and, without
 * `error: true`, its promise can resolve to `undefined`, the result of a skipped call.
 */
export type Dedupable<F extends AsyncMethod, C extends DedupeCheck> = DedupeTakes<F, C> & (C['error'] extends true
  ? unknown
  : Skippable<F>)

/**
 * @description `Method.Dedupe()`.
 */
export interface DedupeDecorator<C extends DedupeCheck> {
  <F extends AsyncMethod>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<F> & Dedupable<F, C>,
  ): TypedPropertyDescriptor<F>
  <This, F extends AsyncMethod>(method: F & Dedupable<F, C>, context: ClassMethodDecoratorContext<This, F>): F
}

/**
 * @description `Fn.Dedupe()`.
 */
export type DedupeFnDecorator<C extends DedupeCheck> = <F extends AsyncMethod>(fn: F & Dedupable<F, C>) => F

/**
 * @description `Dedupe.forget` args: the key, as `key` or `entries` returns it, and the `shared` name it lives under.
 */
export type DedupeForgetArgs = {

  /**
   * The key to free, as `key` or `entries` returned it.
   */
  key: string

  /**
   * The scope whose lock store holds it; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * The `shared` name of the `Dedupe` that took it.
   */
  shared: string
}

/**
 * @description `Method.Filter` args: `if` decides from the arguments whether a call runs.
 */
export type FilterArgs<P extends unknown[] = unknown[]> = {

  /**
   * Whether the call runs: takes the method's arguments; `true` runs the method, anything else skips it and the call
   * resolves to `undefined`. One that throws rejects the call with its error.
   */
  if: (...params: P) => boolean

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope
}

/**
 * @description Rejects a method whose arguments `if` cannot take, or whose promise cannot resolve to `undefined`.
 */
export type Filterable<F extends AsyncMethod, P extends unknown[]> = [(...params: P) => unknown] extends [
  (...params: Parameters<F>) => unknown
]
  ? undefined extends Awaited<ReturnType<F>>
    ? unknown
    : { 'a filtered call resolves to undefined: return Promise<T | undefined>': never }
  : { 'if must take the arguments of the method': never }

/**
 * @description `Method.Filter()`: an async method whose promise can resolve to `undefined`, and whose arguments `if`
 * takes.
 */
export interface FilterDecorator<P extends unknown[]> {
  <F extends AsyncMethod>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<F> & Filterable<F, P>,
  ): TypedPropertyDescriptor<F>
  <This, F extends AsyncMethod>(method: F & Filterable<F, P>, context: ClassMethodDecoratorContext<This, F>): F
}

/**
 * @description The Standard Schema interface `Method.Args` reads: `validate` gives a value of type `T` or issues,
 * each with a `message`, a `path` and, as some libraries give it, a `code`.
 */
export type StandardSchemaLike<T = unknown> = {
  readonly '~standard': {
    readonly types?: {
      readonly input: unknown
      readonly output: T
    } | undefined
    readonly validate: (value: unknown) => Promise<StandardResultLike<T>> | StandardResultLike<T>
    readonly vendor: string
    readonly version: 1
  }
}

export type StandardIssueLike = {
  readonly code?: unknown
  readonly message: string
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> | undefined
}

export type StandardResultLike<T> =
  | {
    readonly issues: readonly StandardIssueLike[]
  }
  | {
    readonly issues?: undefined
    readonly value: T
  }

/**
 * @description What `Method.Args` takes for one argument: a Standard Schema, a function mapping it (given every
 * argument as well), or `undefined` to leave it as given.
 */
export type ArgEntry = StandardSchemaLike<any> | ((value: unknown, args: unknown[]) => unknown) | undefined

/**
 * @description The type an `ArgEntry` gives its parameter.
 */
export type ArgOutput<E> = E extends StandardSchemaLike<infer T>
  ? T
  : E extends (...args: any[]) => infer R
    ? R
    : unknown

/**
 * @description What `Method.Args` builds its failure from: the issues in `args`, and where they were found.
 */
export type FailureClassArgs = {

  /**
   * The issues found, each with its path and message.
   */
  args: ValidationArgs

  /**
   * The method's name and every issue, on one line.
   */
  message: string

  /**
   * The decorated method's name.
   */
  method: string

  /**
   * The decorator throwing it, `Method.Args` or `Method.Return`.
   */
  sender: string
}

/**
 * @description A failure class `Method.Args` throws: built from the library's failure args, `args` holding the issues.
 */
export type FailureClass = new (args: FailureClassArgs) => Issue

/**
 * @description `Method.Args` args.
 */
export type ArgsArgs<O extends readonly ArgEntry[]> = {

  /**
   * The failure class thrown on issues, built from the library's failure args.
   *
   * @default ValidationFailure
   */
  exception?: FailureClass

  /**
   * The arguments' names, by position, each issue's `path` starting with its argument's; the position (`[0]`) for an
   * argument without one.
   */
  names?: readonly string[]

  /**
   * An entry per argument position: a Standard Schema, a function `(value, args) => mapped`, or `undefined` to leave
   * the argument as given.
   */
  of: O

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope
}

type ArgFits<P extends unknown[], K, E> = E extends undefined
  ? true
  : K extends keyof P
    ? [ArgOutput<E>] extends [P[K]] ? true : false
    : P extends readonly (infer I)[]
      ? number extends P['length'] ? [ArgOutput<E>] extends [I] ? true : false : false
      : false

/**
 * @description Rejects a method a parameter of which cannot take what its entry in `of` gives.
 */
export type Mappable<F extends AnyMethod, O extends readonly ArgEntry[]> = false extends {
  [K in keyof O]: ArgFits<Parameters<F>, K, O[K]>
}[number]
  ? { 'each entry of of must give the type of its parameter': never }
  : unknown

/**
 * @description `Method.Args()`: each parameter takes what its entry in `of` gives.
 */
export interface ArgsDecorator<O extends readonly ArgEntry[]> {
  <F extends AnyMethod>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<F> & Mappable<F, O>,
  ): TypedPropertyDescriptor<F>
  <This, F extends AnyMethod>(method: F & Mappable<F, O>, context: ClassMethodDecoratorContext<This, F>): F
}

/**
 * @description `Fn.Args()`: each parameter takes what its entry in `of` gives.
 */
export type ArgsFnDecorator<O extends readonly ArgEntry[]> = <F extends AnyMethod>(fn: F & Mappable<F, O>) => F

/**
 * @description What `Method.Return` takes for the result: a Standard Schema, or a function mapping it (given the
 * method's arguments as well).
 */
export type ReturnEntry = StandardSchemaLike<any> | ((value: any, args: unknown[]) => unknown)

/**
 * @description A result holding the value `Method.Return` checks, an `Output` mostly (`Output.wrap`).
 */
export type ReturnWrap<R = any, V = any> = {

  /**
   * Takes the value out of the result for `of`, given the method's arguments as well.
   */
  get: (result: R, args: unknown[]) => V

  /**
   * Puts what `of` gives back into a new result; without it, `of` only validates and the result is returned as it is.
   */
  set?: (value: V, result: R) => R
}

/**
 * @description `Method.Return` args: the schema or function for the result in `of`, the value inside the result in
 * `wrap`, and the failure class thrown in `exception`.
 */
export type ReturnArgs<E extends ReturnEntry, W extends ReturnWrap | undefined = undefined> = {

  /**
   * The failure class thrown on issues, built from the library's failure args.
   *
   * @default RuntimeFailure
   */
  exception?: FailureClass

  /**
   * A Standard Schema validating the result and giving the value it outputs, or a function `(value, args) => mapped`
   * giving its result.
   */
  of: E

  /**
   * The scope whose logger, stores and telemetry the decorator uses; the global scope when left out.
   */
  scope?: TsFoundationScope

  /**
   * The value inside the result `of` checks: `get` takes it out, `set` puts what `of` gives back.
   */
  wrap?: W
}

type ReturnFits<T, E, W> = W extends ReturnWrap
  ? [W['get']] extends [(result: T, args: unknown[]) => unknown]
    ? W extends { set: (value: infer V, result: any) => infer R }
      ? [ArgOutput<E>] extends [V] ? [R] extends [T] ? true : false : false
      : true
    : false
  : [ArgOutput<E>] extends [T] ? true : false

/**
 * @description Rejects a method whose result, awaited, `of` cannot give, or `wrap` cannot take and give back.
 */
export type Returnable<F extends AnyMethod, E, W> = ReturnFits<Awaited<ReturnType<F>>, E, W> extends true
  ? unknown
  : { 'of, through wrap when given, must give the result type of the method': never }

/**
 * @description `Method.Return()`: `of`, through `wrap` when given, gives the method's result type.
 */
export interface ReturnDecorator<E extends ReturnEntry, W extends ReturnWrap | undefined> {
  <F extends AnyMethod>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<F> & Returnable<F, E, W>,
  ): TypedPropertyDescriptor<F>
  <This, F extends AnyMethod>(method: F & Returnable<F, E, W>, context: ClassMethodDecoratorContext<This, F>): F
}

/**
 * @description `Fn.Return()`: `of`, through `wrap` when given, gives the function's result type.
 */
export type ReturnFnDecorator<E extends ReturnEntry, W extends ReturnWrap | undefined> = <F extends AnyMethod>(
  fn: F & Returnable<F, E, W>,
) => F

/**
 * @description A function wrapper (`Fn`): `M` is the kind of function it accepts; the wrapper has the function's
 * type.
 */
export type FnDecorator<M extends (...args: any[]) => unknown> = <F extends M>(fn: F) => F

/**
 * @description `Fn.Single()` without `error: true`: the function's promise must be able to resolve to
 * `undefined`, and `by` must take the function's arguments.
 */
export type SingleFnDecorator<P extends unknown[] = unknown[]> = <F extends AsyncMethod>(
  fn: F & Groupable<F, P> & Skippable<F>,
) => F

/**
 * @description `Fn.Once()`: the function must return `void` or `Promise<void>`.
 */
export type OnceFnDecorator = <F extends AnyMethod>(fn: F & VoidResult<F>) => F

/**
 * @description `Fn.Bulk()`: the function takes the entries array and returns `Promise<void>`.
 */
export type BulkFnDecorator<T> = <F extends BulkMethod<T>>(fn: F & VoidResult<F>) => F

/**
 * @description `Fn.Split()`: the function takes the entries array and returns `Promise<void>`.
 */
export type SplitFnDecorator<T> = BulkFnDecorator<T>

/**
 * @description `Fn.Tap()`: an async function, whose arguments the picks take and whose awaited result `out` takes.
 */
export type TapFnDecorator<PIn extends unknown[], POut extends unknown[], PErr extends unknown[], R> = <
  F extends AsyncMethod
>(fn: F & Tappable<F, PIn, POut, PErr, R>) => F

/**
 * @description A `Fn` wrapper taking `by`: a function of the kind `M` (async by default) whose arguments `by` takes.
 */
export type GroupedFnDecorator<P extends unknown[], M extends AnyMethod = AsyncMethod> = <F extends M>(
  fn: F & Groupable<F, P>,
) => F

/**
 * @description `Fn.Trace()`: `attributes` takes the function's arguments.
 */
export type TraceFnDecorator<P extends unknown[]> = <F extends AnyMethod>(fn: F & Traceable<F, P>) => F

/**
 * @description `Fn.Filter()`: an async function whose promise can resolve to `undefined`, and whose arguments `if`
 * takes.
 */
export type FilterFnDecorator<P extends unknown[]> = <F extends AsyncMethod>(fn: F & Filterable<F, P>) => F

/**
 * @description `Fn.TryCatch()`: `logging.args`, `resolve` and `transform` take the function's arguments and `resolve`
 * returns its result type.
 */
export type TryCatchFnDecorator<P extends unknown[], T> = <F extends AnyMethod>(fn: F & Catchable<F, P, T>) => F
