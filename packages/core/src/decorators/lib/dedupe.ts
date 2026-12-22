import { OperationAbortedIssue, TypeFailure } from '../../exceptions'
import { scopeOf, TsFoundationScope } from '../../lifecycle/lib/scope'
import { LockStore, StoreKey } from '../../stores'

import { checkSignal } from './abort'
import {
  Call,
  classNameOf,
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  DedupeArgs,
  DedupeDecorator,
  DedupeEntriesArgs,
  DedupeFnDecorator,
  DedupeKeyArgs,
} from './method.types'
import {
  checkSharedKey,
  lockStoreOf,
  toStoreFailure,
} from './shared-lock'
import { recordEvent } from './telemetry'
import { report } from './try-catch'

export const DECORATOR = 'Method.Dedupe'

/**
 * @description The fixed prefix of a key's id in the lock store, so no other decorator's id can match it.
 */
const PREFIX = 'dedupe:'

/**
 * @description Frees a key a call took; resolves once it is freed or its failure reported.
 */
type Release = () => Promise<void>

/**
 * @description Takes keys for one owner: a `Release` per key taken, `undefined` per key already seen.
 */
type Take = (owner: object, keys: readonly string[], fn: string) => Promise<Array<Release | undefined>>

type Checked = {
  entries?: ((entry: unknown) => unknown) | undefined
  error: boolean
  foundation_scope: TsFoundationScope
  key?: ((...params: unknown[]) => unknown) | undefined
  max_keys?: number | undefined
  shared?: string | undefined
  ttl_ms: number
}

const checkArgs = (args: DedupeArgs | undefined): Checked => {
  const {
    entries,
    error,
    key,
    max_keys,
    scope,
    shared,
    ttl_ms,
  } = (args || {}) as Partial<DedupeEntriesArgs & DedupeKeyArgs> & { entries?: unknown; key?: unknown }

  const given = [key, entries].filter(value => value !== undefined)

  if (given.length !== 1) {
    throw new TypeFailure({ message: `${ DECORATOR } takes key or entries, one of them` })
  }

  if (key !== undefined && typeof key !== 'function') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a function as key` })
  }

  if (entries !== undefined && typeof entries !== 'function') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a function as entries` })
  }

  if (typeof ttl_ms !== 'number' || !Number.isFinite(ttl_ms) || ttl_ms <= 0) {
    throw new TypeFailure({ message: `${ DECORATOR } takes a positive ttl_ms` })
  }

  if (args && 'shared' in args) checkSharedKey(DECORATOR, shared)

  if (max_keys !== undefined) {
    if (!Number.isSafeInteger(max_keys) || max_keys <= 0) {
      throw new TypeFailure({ message: `${ DECORATOR } takes a positive whole max_keys` })
    }

    if (shared !== undefined) throw new TypeFailure({ message: `${ DECORATOR } takes max_keys without shared only` })
  }

  if (error !== undefined && typeof error !== 'boolean') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a boolean error` })
  }

  return {
    entries: entries,
    error: error === true,
    foundation_scope: scopeOf(DECORATOR, scope),
    key: key,
    max_keys,
    shared,
    ttl_ms,
  }
}

export const keyOf = (value: unknown): string => {
  if (typeof value !== 'string' || !value) {
    throw new TypeFailure({ message: `${ DECORATOR } needs a non-empty string as a key` })
  }

  return value
}

export const storeKeyOf = (shared: string, key: string): StoreKey => ({
  id: `${ PREFIX }${ key }`,
  name: shared,
})

/**
 * @description Keys in this process, per owner: a map of key to expiry. One `ttl_ms` per decorator keeps the map in
 * expiry order, so each take drops the expired keys from its front, and `max_keys` evicts from it.
 */
const localTake = ({ max_keys: maxKeys, ttl_ms }: Checked): Take => {
  const owners = new WeakMap<object, Map<string, number>>()

  return async (owner, keys) => {
    let seen = owners.get(owner)

    if (!seen) {
      seen = new Map()
      owners.set(owner, seen)
    }

    const now = Date.now()

    for (const [key, expires] of seen) {
      if (expires > now) break

      seen.delete(key)
    }

    return keys.map(key => {
      if (seen.has(key)) return undefined

      const expires = now + ttl_ms

      seen.set(key, expires)

      if (maxKeys !== undefined && seen.size > maxKeys) {
        const [oldest] = seen.keys()

        if (oldest !== undefined) seen.delete(oldest)
      }

      return async () => {
        if (seen.get(key) === expires) seen.delete(key)
      }
    })
  }
}

/**
 * @description Keys in the scope's lock store, `{ name: shared, id: 'dedupe:<key>' }`, acquired for `ttl_ms` all at
 * once and never renewed. When any acquire fails, the keys the others took are released and `StoreFailure` thrown.
 */
const sharedTake = ({ foundation_scope: foundationScope, shared = '', ttl_ms }: Checked): Take => {
  const releaseOf = (store: LockStore, key: StoreKey, token: string, fn: string, owner: object): Release =>
    async () => {
      try {
        await store.release({
          key,
          token,
        })
      }
      catch (cause) {
        const sender = classNameOf(owner) ?? 'unknown'

        report({
          decorator: DECORATOR,
          function: fn,
          issue: toStoreFailure({
            cause,
            decorator: DECORATOR,
            method: fn,
            shared,
          }),
          level: 'error',
          method: fn,
          picked: undefined,
          scope: foundationScope,
          sender,
        })
      }
    }

  return async (owner, keys, fn) => {
    const store = lockStoreOf(DECORATOR, shared, foundationScope)
    const storeKeys = keys.map(key => storeKeyOf(shared, key))
    const settled = await Promise.allSettled(storeKeys.map(async key => store.acquire({
      key,
      ttl_ms,
    })))
    const taken = settled.map((outcome, index) => outcome.status === 'fulfilled' && outcome.value !== undefined
      ? releaseOf(store, storeKeys[index] as StoreKey, outcome.value, fn, owner)
      : undefined)
    const failed = settled.find(outcome => outcome.status === 'rejected')

    if (failed) {
      await Promise.all(taken.map(async release => release?.()))

      throw toStoreFailure({
        cause: failed.reason,
        decorator: DECORATOR,
        method: fn,
        shared,
      })
    }

    return taken
  }
}

const buildDedupe = (args: DedupeArgs | undefined): Wrap => {
  const checked = checkArgs(args)
  const {
    entries,
    error,
    foundation_scope: foundationScope,
    key,
    shared,
  } = checked
  const take = shared === undefined ? localTake(checked) : sharedTake(checked)

  const skip = (fn: string, size: number, rejects: boolean): undefined => {
    recordEvent(foundationScope, {
      decorator: DECORATOR,
      function: fn,
      name: 'deduped',
      scope: foundationScope.name,
      size,
    })

    if (rejects && error) throw new OperationAbortedIssue()

    return undefined
  }

  const run = async (
    method: (call: Call) => unknown,
    call: Call,
    held: readonly Release[],
  ): Promise<unknown> => {
    try {
      return await method(call)
    }
    catch (caught: unknown) {
      await Promise.all(held.map(async release => release()))

      throw caught
    }
  }

  if (key) {
    return (method, scope) => async call => {
      checkSignal(call.context.signal)

      const fn = scope.functionOf(call.self)
      const [taken] = await take(scope.ownerOf(call.self), [keyOf(key(...call.params))], fn)

      if (!taken) return skip(fn, 1, true)

      return run(method, call, [taken])
    }
  }

  const entryKey = entries ?? (() => undefined)

  return (method, scope) => async call => {
    checkSignal(call.context.signal)

    const fn = scope.functionOf(call.self)
    const [batch, ...rest] = call.params

    if (!Array.isArray(batch)) {
      throw new TypeFailure({ message: `${ DECORATOR }({ entries }) needs an array as the first argument` })
    }

    const unique = new Map<string, unknown>()

    for (const entry of batch as unknown[]) {
      const id = keyOf(entryKey(entry))

      if (!unique.has(id)) unique.set(id, entry)
    }

    const ids = [...unique.keys()]
    const taken = await take(scope.ownerOf(call.self), ids, fn)
    const kept = ids.flatMap((id, index) => taken[index] ? [unique.get(id)] : [])
    const held = taken.filter(release => release !== undefined)
    const dropped = batch.length - kept.length

    if (!kept.length) return skip(fn, dropped, true)

    if (dropped) skip(fn, dropped, false)

    return run(method, {
      ...call,
      params: [kept, ...rest],
    }, held)
  }
}

/**
 * @description Skips a call, or the entries of a batch, already handled within `ttl_ms`: idempotency for
 * at-least-once deliveries such as a `BroadcastListener` with a `group`, redelivered webhooks or retried queues.
 * Async methods only.
 *
 * With `key`, taking the method's arguments, the first call with a key runs; a repeat within `ttl_ms`, also one
 * made while the first still runs, resolves to `undefined` without running, or with `error: true` rejects with
 * `OperationAbortedIssue`. With `entries`, taking one entry of the first parameter, an array, the method gets a new
 * array of the entries whose key it took, in order, the first of each key in the batch; other arguments pass
 * through and the caller's array is left as it is. With none left, the method is not called, and the call resolves
 * or rejects as a skipped one. A key that is not a non-empty string, a `key` or `entries` that throws, or with
 * `entries` a first argument that is not an array, rejects the call with `TypeFailure` without running it.
 *
 * A call that fails or is canceled frees the keys it took, so a retry handles them again; a call that succeeds
 * leaves them until `ttl_ms` has passed since it took them, so a call longer than `ttl_ms` lets a repeat in.
 *
 * Without `shared`, keys live in this process, per instance (the class for a static method); `max_keys` caps them,
 * the oldest evicted first. With `shared`, they live in the scope's `LockStore` as `{ name: shared, id:
 * 'dedupe:<key>' }`, acquired for `ttl_ms` and never renewed, a batch's keys all at once: the first process to take
 * a key handles it. No lock store rejects with `TypeFailure`, a failing one with `StoreFailure` and the method does
 * not run; a failed release is reported, the key then expiring on its own.
 *
 * Each skipped call, or batch with entries dropped, records a `deduped` event with `size`, the entries dropped (`1`
 * for a call). Put `Dedupe` above `Split` (a part sent again is not a repeat) and above `Retry`, under
 * `BroadcastListener` or `Cron`. With `Bulk`, `key` on the call feeding it keeps repeats out of the batch.
 *
 * @example
 *
 * ```ts
 * class Billing {
 *
 *   @Method.BroadcastListener({
 *     channel: OrderPlaced,
 *     group: 'billing',
 *   })
 *   @Method.Dedupe({
 *     key: (message: OrderPlacedMessage) => message.order_id,
 *     shared: 'orders.placed',
 *     ttl_ms: 86_400_000,
 *   })
 *   async onPlaced (message: OrderPlacedMessage): Promise<void> { … }
 *
 *   @Method.Dedupe({
 *     entries: (event: AnalyticsEvent) => event.id,
 *     shared: 'analytics.sent',
 *     ttl_ms: 86_400_000,
 *   })
 *   async send (events: AnalyticsEvent[]): Promise<void> { … }
 *
 * }
 * ```
 */
export function Dedupe<P extends unknown[]> (args: DedupeKeyArgs<P> & { error: true }): DedupeDecorator<{
  by: 'key'
  error: true
  params: P
}>
export function Dedupe<P extends unknown[]> (args: DedupeKeyArgs<P>): DedupeDecorator<{
  by: 'key'
  error: false
  params: P
}>
export function Dedupe<E> (args: DedupeEntriesArgs<E> & { error: true }): DedupeDecorator<{
  by: 'entries'
  entry: E
  error: true
}>
export function Dedupe<E> (args: DedupeEntriesArgs<E>): DedupeDecorator<{
  by: 'entries'
  entry: E
  error: false
}>
export function Dedupe (args: DedupeArgs): unknown {
  return decorate(buildDedupe(args))
}

/**
 * @description The function form of `Method.Dedupe`: `Fn.Dedupe(args)(fn)` returns a wrapper of `fn`'s type; without
 * `shared`, its keys are the wrapper's own.
 */
export function DedupeFn<P extends unknown[]> (args: DedupeKeyArgs<P> & { error: true }): DedupeFnDecorator<{
  by: 'key'
  error: true
  params: P
}>
export function DedupeFn<P extends unknown[]> (args: DedupeKeyArgs<P>): DedupeFnDecorator<{
  by: 'key'
  error: false
  params: P
}>
export function DedupeFn<E> (args: DedupeEntriesArgs<E> & { error: true }): DedupeFnDecorator<{
  by: 'entries'
  entry: E
  error: true
}>
export function DedupeFn<E> (args: DedupeEntriesArgs<E>): DedupeFnDecorator<{
  by: 'entries'
  entry: E
  error: false
}>
export function DedupeFn (args: DedupeArgs): unknown {
  return decorateFn(buildDedupe(args))
}
