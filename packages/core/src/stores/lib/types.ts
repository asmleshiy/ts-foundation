/**
 * @description Where a shared value lives: `name` is the method's `shared` key, `id` the arguments' key when
 * the value depends on them. Adapters build the physical key from it, their prefix and the store kind.
 */
export type StoreKey = {
  id?: string
  name: string
}

export type CacheDeleteArgs = {
  key: StoreKey
}

export type CacheGetArgs = {
  key: StoreKey
}

export type CacheSetArgs = {
  key: StoreKey
  ttl_ms?: number
  value: string
}

/**
 * @description A shared cache of encoded values.
 *
 * - `get`: the value last set, or `undefined` when missing or expired;
 * - `set`: replaces the value; with `ttl_ms` it expires `ttl_ms` later, without it never expires;
 * - `delete`: removes the value; a missing key is not an error.
 */
export type CacheStore = {
  delete: (args: CacheDeleteArgs) => Promise<void>
  get: (args: CacheGetArgs) => Promise<string | undefined>
  set: (args: CacheSetArgs) => Promise<void>
}

export type LockAcquireArgs = {
  key: StoreKey
  ttl_ms: number
}

export type LockExtendArgs = {
  key: StoreKey
  token: string
  ttl_ms: number
}

export type LockReleaseArgs = {
  key: StoreKey
  token: string
}

/**
 * @description A shared lock with expiry.
 *
 * - `acquire`: atomic; a new token when the key is free or its lock expired, otherwise `undefined`;
 * - `extend`: resets the expiry to `ttl_ms` from now while the token holds the lock; `false` once it is lost;
 * - `release`: frees the key only when the token holds it.
 */
export type LockStore = {
  acquire: (args: LockAcquireArgs) => Promise<string | undefined>
  extend: (args: LockExtendArgs) => Promise<boolean>
  release: (args: LockReleaseArgs) => Promise<void>
}

export type RateTakeArgs = {
  key: StoreKey
  limit: number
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
  key: StoreKey
  values: string[]
}

export type QueueClaimArgs = {
  key: StoreKey
  limit: number
  ttl_ms: number
}

export type QueueExtendArgs = {
  ids: string[]
  key: StoreKey
  ttl_ms: number
}

export type QueueAckArgs = {
  ids: string[]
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
  channel: string
  message: string
}

export type BusSubscribeArgs = {
  channel: string
  group?: string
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
