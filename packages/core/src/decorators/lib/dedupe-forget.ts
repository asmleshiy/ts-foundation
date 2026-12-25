import { TypeFailure } from '../../exceptions'
import { scopeOf } from '../../lifecycle/lib/scope'

import { DECORATOR, keyOf, storeKeyOf } from './dedupe'
import { DedupeForgetArgs } from './method.types'
import {
  checkSharedKey,
  lockStoreOf,
  toStoreFailure,
} from './shared-lock'

const FORGET = `${ DECORATOR }.forget`

type DedupeNamespace = {

  /**
   * @description Frees a key a shared `Method.Dedupe` took, before its `ttl_ms`, for every process sharing the lock
   * store: the next call or entry with that key runs. `key` is the plain key, as `key` or `entries` returned it.
   * See {@link forget}.
   */
  forget: (args: DedupeForgetArgs) => Promise<void>
}

/**
 * @description Frees the key `{ name: shared, id: 'dedupe:<key>' }` in the scope's `LockStore` with its `delete`,
 * whoever holds it; a key not taken resolves. A call still running with the key keeps running, and a repeat may run
 * alongside it; its release later finds the key gone and does nothing. Keys of a `Dedupe` without `shared` live in
 * their process and are not reached.
 *
 * An empty `shared`, a key that is not a non-empty string, no lock store, or one without `delete`, rejects with
 * `TypeFailure`; a store error with `StoreFailure`, the store's error as its `cause`.
 *
 * @example
 *
 * ```ts
 * await Dedupe.forget({
 *   key: order.id,
 *   shared: 'orders.placed',
 * })
 * ```
 */
const forget = async (args: DedupeForgetArgs): Promise<void> => {
  const { key, scope, shared } = args || {}

  checkSharedKey(FORGET, shared)

  const id = keyOf(key)
  const foundationScope = scopeOf(FORGET, scope)
  const store = lockStoreOf(FORGET, shared, foundationScope)

  if (!store.delete) {
    const where = `the scope '${ foundationScope.name }'`

    throw new TypeFailure({ message: `${ FORGET } needs a lock store with delete on ${ where }` })
  }

  try {
    await store.delete({ key: storeKeyOf(shared, id) })
  }
  catch (cause) {
    throw toStoreFailure({
      cause,
      decorator: FORGET,
      method: FORGET,
      shared,
    })
  }
}

/**
 * @description What goes with `Method.Dedupe` outside a call: `Dedupe.forget({ key, shared })` frees a key taken in
 * shared mode.
 */
export const Dedupe: Readonly<DedupeNamespace> = Object.freeze({ forget })
