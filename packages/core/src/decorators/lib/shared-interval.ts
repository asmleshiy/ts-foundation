import { TsFoundationScope } from '../../lifecycle/lib/scope'
import { LockStore, StoreKey } from '../../stores'

import { lockStoreOf, toStoreFailure } from './shared-lock'

type Timer = ReturnType<typeof setTimeout>

/**
 * @description A timer that a runtime may let the process exit without.
 */
type Releasable = {
  unref?: () => void
}

/**
 * @description The lock one scheduled run takes in shared mode: its key, and how long it is held and each renewal
 * extends it.
 */
export type SharedLock = {
  key: StoreKey
  ttl_ms: number
}

type SharedRun = {
  decorator: string
  foundation_scope: TsFoundationScope
  method: string
  run: () => Promise<unknown>
  shared: string
}

/**
 * @description Lets the process exit while a timer is pending, where the runtime supports it.
 */
export const unref = (timer: Timer): void => {
  const { unref: release } = timer as Releasable

  release?.call(timer)
}

/**
 * @description The shared-mode attempt of a scheduled run: it runs `run` only while holding the lock it is given, and
 * resolves to whether it ran. The lock is acquired for its `ttl_ms`, renewed every `ttl_ms / 3` while `run` goes on,
 * and left to expire after. No lock store rejects with `TypeFailure`, a store error with `StoreFailure`.
 */
export const sharedRun = ({
  decorator,
  foundation_scope: foundationScope,
  method,
  run,
  shared,
}: SharedRun): (lock: SharedLock) => Promise<boolean> => {
  const take = async (store: LockStore, { key, ttl_ms }: SharedLock): Promise<string | undefined> => {
    try {
      return await store.acquire({
        key,
        ttl_ms,
      })
    }
    catch (cause) {
      throw toStoreFailure({
        cause,
        decorator,
        method,
        shared,
      })
    }
  }

  const keep = (store: LockStore, held: string, { key, ttl_ms }: SharedLock): () => void => {
    let stopped = false
    let timer: Timer | undefined

    const schedule = (): void => {
      timer = setTimeout(() => {
        void store
          .extend({
            key,
            token: held,
            ttl_ms,
          })
          .catch(() => false)
          .then(kept => {
            if (kept && !stopped) schedule()
          })
      }, ttl_ms / 3)
      unref(timer)
    }

    schedule()

    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }

  return async lock => {
    const store = lockStoreOf(decorator, shared, foundationScope)
    const held = await take(store, lock)

    if (held === undefined) return false

    const stop = keep(store, held, lock)

    try {
      await run()
    }
    finally {
      stop()
    }

    return true
  }
}
