/**
 * @description Where a shared value lives: `name` is the method's `shared` key, `id` the arguments' key when
 * the value depends on them. Adapters build the physical key from it, their prefix and the store kind.
 */
export type StoreKey = {
  id?: string
  name: string
}

export type CacheDeleteArgs = {

  /**
   * Where the value lives: `name` is the decorator's `shared` key, `id` the group or arguments' key.
   */
  key: StoreKey
}

/**
 * @description What `CacheStore.get` reads: the value, absent when missing or expired, and the generation of the
 * key's name, `'0'` before any `delete` of that name.
 */
export type CacheEntry = {
  generation: string
  value?: string
}

export type CacheGetArgs = {

  /**
   * Where the value lives: `name` is the decorator's `shared` key, `id` the group or arguments' key.
   */
  key: StoreKey
}

export type CacheSetArgs = {

  /**
   * Writes only while it is still the generation of `key.name`; `set` returns `false` otherwise.
   */
  generation?: string

  /**
   * Where the value lives: `name` is the decorator's `shared` key, `id` the group or arguments' key.
   */
  key: StoreKey

  /**
   * How long the value lasts, in milliseconds; never expires when left out.
   */
  ttl_ms?: number

  /**
   * The encoded value.
   */
  value: string
}

/**
 * @description A shared cache of encoded values, with a generation per key name that every `delete` of the name
 * advances, so a value computed before a delete is not written after it.
 *
 * - `get`: the value last set, unless missing or expired, and the generation of `key.name`;
 * - `set`: replaces the value; with `ttl_ms` it expires `ttl_ms` later, without it never expires; with
 *   `generation`, it writes only while that is still the generation of `key.name`, and returns `false` otherwise;
 * - `delete`: advances the generation of `key.name` and removes the value, in one atomic step; a missing key is
 *   not an error.
 */
export type CacheStore = {
  delete: (args: CacheDeleteArgs) => Promise<void>
  get: (args: CacheGetArgs) => Promise<CacheEntry>
  set: (args: CacheSetArgs) => Promise<boolean>
}

export type LockAcquireArgs = {

  /**
   * Where the value lives: `name` is the decorator's `shared` key, `id` the group or arguments' key.
   */
  key: StoreKey

  /**
   * How long the lock lasts without an `extend`, in milliseconds.
   */
  ttl_ms: number
}

export type LockExtendArgs = {

  /**
   * Where the value lives: `name` is the decorator's `shared` key, `id` the group or arguments' key.
   */
  key: StoreKey

  /**
   * The token `acquire` returned.
   */
  token: string

  /**
   * The new expiry, in milliseconds from now.
   */
  ttl_ms: number
}

export type LockReleaseArgs = {

  /**
   * Where the value lives: `name` is the decorator's `shared` key, `id` the group or arguments' key.
   */
  key: StoreKey

  /**
   * The token `acquire` returned.
   */
  token: string
}

export type LockDeleteArgs = {

  /**
   * Where the lock lives, freed whoever holds it.
   */
  key: StoreKey
}

/**
 * @description A shared lock with expiry.
 *
 * - `acquire`: atomic; a new token when the key is free or its lock expired, otherwise `undefined`;
 * - `extend`: resets the expiry to `ttl_ms` from now while the token holds the lock; `false` once it is lost;
 * - `release`: frees the key only when the token holds it;
 * - `delete`, optional: frees the key whoever holds it, a missing key resolving; a forced free, which `Dedupe.forget`
 *   needs and which breaks the exclusion of a holder still running.
 */
export type LockStore = {
  acquire: (args: LockAcquireArgs) => Promise<string | undefined>
  delete?: (args: LockDeleteArgs) => Promise<void>
  extend: (args: LockExtendArgs) => Promise<boolean>
  release: (args: LockReleaseArgs) => Promise<void>
}

export type RateTakeArgs = {

  /**
   * Where the value lives: `name` is the decorator's `shared` key, `id` the group or arguments' key.
   */
  key: StoreKey

  /**
   * Starts allowed in any `per_ms` window.
   */
  limit: number

  /**
   * The window's length, in milliseconds.
   */
  per_ms: number
}

export type RateTakeResult = {
  allowed: boolean
  retry_in_ms: number
}

/**
 * @description A shared sliding-window rate.
 *
 * - `take`: atomic; when fewer than `limit` starts fall in the last `per_ms`, records a start and returns
 *   `allowed: true`; otherwise records nothing and returns `allowed: false` with `retry_in_ms` until the oldest
 *   start leaves the window.
 */
export type RateStore = {
  take: (args: RateTakeArgs) => Promise<RateTakeResult>
}

export type QueueEntry = {
  id: string
  value: string
}

export type QueuePushArgs = {

  /**
   * Where the value lives: `name` is the decorator's `shared` key, `id` the group or arguments' key.
   */
  key: StoreKey

  /**
   * The encoded entries, in order.
   */
  values: string[]
}

export type QueueClaimArgs = {

  /**
   * Where the value lives: `name` is the decorator's `shared` key, `id` the group or arguments' key.
   */
  key: StoreKey

  /**
   * Entries claimed at most.
   */
  limit: number

  /**
   * How long the claim lasts without an `extend`, in milliseconds.
   */
  ttl_ms: number
}

export type QueueExtendArgs = {

  /**
   * The ids of the claimed entries.
   */
  ids: string[]

  /**
   * Where the value lives: `name` is the decorator's `shared` key, `id` the group or arguments' key.
   */
  key: StoreKey

  /**
   * The new expiry of the claim, in milliseconds from now.
   */
  ttl_ms: number
}

export type QueueAckArgs = {

  /**
   * The ids of the entries to remove.
   */
  ids: string[]

  /**
   * Where the value lives: `name` is the decorator's `shared` key, `id` the group or arguments' key.
   */
  key: StoreKey
}

/**
 * @description A shared queue of encoded values, sent at least once.
 *
 * - `push`: appends the values, in order, as one write: all or none;
 * - `claim`: atomic; up to `limit` entries that are unclaimed or whose claim expired, oldest first, each
 *   claimed for `ttl_ms`; parallel claims never return the same entry;
 * - `extend`: resets the claim of the entries still in the queue to `ttl_ms` from now;
 * - `ack`: removes the entries; a missing entry is not an error.
 */
export type QueueStore = {
  ack: (args: QueueAckArgs) => Promise<void>
  claim: (args: QueueClaimArgs) => Promise<QueueEntry[]>
  extend: (args: QueueExtendArgs) => Promise<void>
  push: (args: QueuePushArgs) => Promise<void>
}

export type BusHandler = (message: string) => Promise<void> | void

export type BusPublishArgs = {

  /**
   * The channel's name, under the adapter's namespace.
   */
  channel: string

  /**
   * The encoded message.
   */
  message: string
}

export type BusSubscribeArgs = {

  /**
   * The channel's name, under the adapter's namespace.
   */
  channel: string

  /**
   * The group sharing the messages: one subscription of it gets each message, at least once. Without it, the
   * subscription gets each message published while it is subscribed, at most once.
   */
  group?: string

  /**
   * Called with each message, one at a time.
   */
  handler: BusHandler
}

/**
 * @description Stops a subscription: no message is handed to it afterwards; a message of a group it was handling
 * goes to another subscription of the group.
 */
export type BusUnsubscribe = () => Promise<void>

/**
 * @description A message bus across processes and services. Adapters put channels under a namespace of their own,
 * outside any store prefix, so services meet on a channel by its name.
 *
 * - `publish`: sends the message to the channel;
 * - `subscribe`: resolves once subscribed. Without `group`, the subscription gets each message published while it
 *   is subscribed, at most once; with `group`, one subscription of the group gets each message, at least once. A
 *   group exists from its first subscription and keeps the messages published while none of its subscriptions
 *   runs; a message is acknowledged once its handler settles, and goes to another subscription of the group when
 *   its own stops, or its process dies, first;
 * - a subscription handles one message at a time, in publish order, except that a message handed over from a
 *   stopped subscription may come after later ones; a handler's rejection does not stop it.
 */
export type BusStore = {
  publish: (args: BusPublishArgs) => Promise<void>
  subscribe: (args: BusSubscribeArgs) => Promise<BusUnsubscribe>
}
