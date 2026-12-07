import { StoreFailure, TypeFailure } from '../../exceptions'
import { storeOf, TsFoundationScope } from '../../lifecycle/lib/scope'
import { LockStore, StoreKey } from '../../stores'

export const DEFAULT_LEASE_MS = 30_000

export type SharedLockArgs = {
  shared: string
  ttl_ms?: number
}

export type StoreFailureArgs = {
  cause: unknown
  decorator: string
  method: string
  shared: string
}

export type LeaseArgs = {
  decorator: string
  id?: string
  method: string
  shared: string
  store: LockStore
  ttl_ms: number
}

export type Lease = {
  release: () => Promise<void>
}

/**
 * @description Throws `TypeFailure` unless `key` is a non-empty string without `{` or `}`, which a Redis Cluster reads
 * as a hash tag; `field` names it in the message, `shared` or a local cache's `name`.
 */
export function checkSharedKey (
  decorator: string,
  key: unknown,
  field: 'name' | 'shared' = 'shared',
): asserts key is string {
  if (typeof key !== 'string' || key === '' || (/[{}]/).test(key)) {
    throw new TypeFailure({ message: `${ decorator }({ ${ field } }) takes a non-empty key without { or }` })
  }
}

/**
 * @description Throws `TypeFailure` unless `value` is missing or a positive number.
 */
export const checkPositive = (decorator: string, field: string, value: unknown): void => {
  if (value !== undefined && !(typeof value === 'number' && value > 0)) {
    throw new TypeFailure({ message: `${ decorator }({ shared }) takes a positive ${ field }` })
  }
}

/**
 * @description `true` when the args ask for shared mode (`shared` given); then they are checked:
 * `shared` must be a non-empty string and `ttl_ms`, when given, a positive number, else `TypeFailure`.
 */
export const isSharedLock = (decorator: string, args: object | undefined): args is SharedLockArgs => {
  if (!args || !('shared' in args)) return false

  const { shared, ttl_ms } = args as Partial<SharedLockArgs>

  checkSharedKey(decorator, shared)
  checkPositive(decorator, 'ttl_ms', ttl_ms)

  return true
}

/**
 * @description The scope's lock store, read at call time; none rejects with `TypeFailure`.
 */
export const lockStoreOf = (decorator: string, shared: string, scope: TsFoundationScope): LockStore => {
  const found = storeOf('lock', scope)

  if (!found) {
    throw new TypeFailure({
      message: `${ decorator }({ shared: '${ shared }' }) needs a lock store: set one on the scope '${ scope.name }'`,
    })
  }

  return found
}

/**
 * @description A store error as the decorators report it, failing closed: `StoreFailure` with the store's
 * error as its `cause`.
 */
export const toStoreFailure = ({ cause, decorator, method, shared }: StoreFailureArgs): StoreFailure => new StoreFailure({
  cause,
  message: `${ decorator }({ shared: '${ shared }' }): the store failed`,
  method,
  sender: decorator,
})

/**
 * @description Acquires the lock `{ name: shared }`, `{ name: shared, id }` with an `id`, for `ttl_ms` and renews
 * it every `ttl_ms / 3` until released; `undefined` when another holder has it. A store error on acquire throws
 * `StoreFailure`. Renewal stops when `extend` returns `false`, or when it keeps failing until `ttl_ms` has passed
 * since the last renewal: the lease is lost. A release error is ignored; the lease then expires on its own.
 */
export const acquireLease = async (args: LeaseArgs): Promise<Lease | undefined> => {
  const {
    id,
    shared,
    store,
    ttl_ms,
  } = args
  const key: StoreKey = id === undefined
    ? { name: shared }
    : {
      id,
      name: shared,
    }

  let token: string | undefined

  try {
    token = await store.acquire({
      key,
      ttl_ms,
    })
  }
  catch (cause) {
    throw toStoreFailure({
      ...args,
      cause,
    })
  }

  if (token === undefined) return undefined

  const held = token
  const every = ttl_ms / 3

  let released = false
  let renewedAt = Date.now()
  let timer: ReturnType<typeof setTimeout> | undefined

  const renew = async (): Promise<void> => {
    try {
      const kept = await store.extend({
        key,
        token: held,
        ttl_ms,
      })

      if (!kept) return

      renewedAt = Date.now()
    }
    catch {
      if (Date.now() - renewedAt >= ttl_ms) return
    }

    schedule()
  }

  const schedule = (): void => {
    if (released) return

    timer = setTimeout(() => { void renew() }, every)
  }

  schedule()

  return {
    release: async () => {
      released = true
      clearTimeout(timer)

      try {
        await store.release({
          key,
          token: held,
        })
      }
      catch {
        // the lease expires on its own after ttl_ms
      }
    },
  }
}
