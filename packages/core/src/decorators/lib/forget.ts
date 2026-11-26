import { TypeFailure } from '../../exceptions'
import { scopeOf, storeOf } from '../../lifecycle/lib/scope'
import { StoreKey } from '../../stores'

import { ForgetArgs } from './method.types'
import { detachRuns } from './shared-cache'
import { checkSharedKey, toStoreFailure } from './shared-lock'

const DECORATOR = 'Method.forget'

/**
 * @description Drops a cached result of `Instance({ shared })` or `HashTable({ shared, by })` from the scope's
 * `CacheStore` before its `ttl_ms`, for every process sharing the store: `{ name: shared, id }`, the `by` value of
 * the entry, or without `id` the `Instance` value. Change the source first, then forget: a run that starts after
 * the forget reads the new source.
 *
 * A run started before the forget does not write its result after it: the delete advances the generation of
 * `shared`, and a write goes through only while the generation it read is current. This also makes the runs in
 * flight for other ids of `shared` skip their write; their callers still get the result. In this process, a call
 * made after the forget starts a new run instead of joining one in flight; in another process, a call can still
 * join such a run until it settles, and gets its result, which is not stored.
 *
 * Shared mode only: a local cache lives in one instance's memory and expires by its own `ttl_ms`. Forgetting a
 * missing entry resolves. A store error rejects with `StoreFailure`, the store's error as its `cause`; a bad
 * `shared` or `id`, or no cache store in the scope, rejects with `TypeFailure`.
 *
 * @example
 *
 * ```ts
 * class ApiKeys {
 *
 *   @Method.HashTable({
 *     by: (hash: string) => hash,
 *     shared: 'api-keys',
 *     ttl_ms: 60_000,
 *   })
 *   async verify (hash: string): Promise<ApiKey | undefined> { … }
 *
 *   async revoke (hash: string): Promise<void> {
 *     await this.repository.revoke(hash)
 *     await Method.forget({
 *       id: hash,
 *       shared: 'api-keys',
 *     })
 *   }
 *
 * }
 * ```
 */
export const forget = async (args: ForgetArgs): Promise<void> => {
  const { id, shared } = args || {}

  checkSharedKey(DECORATOR, shared)

  if (id !== undefined && typeof id !== 'string') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a string id` })
  }

  const foundationScope = scopeOf(DECORATOR, args.scope)
  const cache = storeOf('cache', foundationScope)

  if (!cache) {
    throw new TypeFailure({
      message: `${ DECORATOR }({ shared: '${ shared }' }) needs a cache store: set one on the scope '${ foundationScope.name }'`,
    })
  }

  const key: StoreKey = { name: shared }

  if (id !== undefined) key.id = id

  detachRuns(shared, id)

  try {
    await cache.delete({ key })
  }
  catch (cause) {
    throw toStoreFailure({
      cause,
      decorator: DECORATOR,
      method: DECORATOR,
      shared,
    })
  }
}
