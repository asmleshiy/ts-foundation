import { TypeFailure } from '../../exceptions'
import { scopeOf, storeOf } from '../../lifecycle/lib/scope'
import { StoreKey } from '../../stores'

import { clearLocal, publishClear } from './local-cache'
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
 * With `name` instead of `shared`, it clears the local caches of `Instance({ name })` and `HashTable({ name })` in
 * this process before it resolves: every result of every instance, or with `id` the entry `by` named `id`. A run in
 * flight loses its entry: its callers still get its result, which is not cached, and the next call runs again. With a
 * `BusStore` in the scope, it then publishes the clear on `ts-foundation.cache.forget.<scope name>`, and every process
 * holding a cache of that name in the scope drops it; a bus error rejects with `StoreFailure`, this process cleared.
 *
 * Forgetting a missing entry or a name no cache holds resolves. A store error rejects with `StoreFailure`, the
 * store's error as its `cause`; both `name` and `shared`, a bad key or `id`, or for `shared` no cache store in the
 * scope, rejects with `TypeFailure`.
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
  const { id, name, shared } = args || {}

  if (name !== undefined && shared !== undefined) {
    throw new TypeFailure({ message: `${ DECORATOR } takes name or shared, not both` })
  }

  if (id !== undefined && typeof id !== 'string') {
    throw new TypeFailure({ message: `${ DECORATOR } takes a string id` })
  }

  if (name !== undefined) {
    checkSharedKey(DECORATOR, name, 'name')

    const clear = {
      id,
      name,
      scope: scopeOf(DECORATOR, args.scope),
    }

    clearLocal(clear)
    await publishClear(clear)

    return
  }

  checkSharedKey(DECORATOR, shared)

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
