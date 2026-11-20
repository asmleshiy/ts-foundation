import { TsFoundationScope } from '../../lifecycle/lib/scope'
import { LockStore, StoreKey } from '../../stores'

import { lockStoreOf, toStoreFailure } from './shared-lock'

export const DECORATOR = 'Method.Interval'

type Timer = ReturnType<typeof setTimeout>

/**
 * @description A timer that a runtime may let the process exit without.
 */
type Releasable = {
  unref?: () => void
}

type SharedRun = {
  every_ms: number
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
 * @description The shared-mode attempt of one interval: it runs `run` only while holding the lock `{ name: shared }`,
 * and resolves to whether it ran. The lock is acquired for `every_ms`, renewed every `every_ms / 3` while `run` goes
 * on, and left to expire after, by the time this process's next run comes. No lock store rejects with `TypeFailure`,
 * a store error with `StoreFailure`.
 */
export const sharedRun = ({
  every_ms,
  foundation_scope: foundationScope,
  method,
  run,
  shared,
}: SharedRun): () => Promise<boolean> => {
  const key: StoreKey = { name: shared }

  const take = async (store: LockStore): Promise<string | undefined> => {
    try {
      return await store.acquire({
        key,
        ttl_ms: every_ms,
      })
    }
    catch (cause) {
      throw toStoreFailure({
        cause,
        decorator: DECORATOR,
        method,
        shared,
      })
    }
  }

  const keep = (store: LockStore, held: string): () => void => {
    let stopped = false
    let timer: Timer | undefined

    const schedule = (): void => {
      timer = setTimeout(() => {
        void store
          .extend({
            key,
            token: held,
            ttl_ms: every_ms,
          })
          .catch(() => false)
          .then(kept => {
            if (kept && !stopped) schedule()
          })
      }, every_ms / 3)
      unref(timer)
    }

    schedule()

    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }

  return async () => {
    const store = lockStoreOf(DECORATOR, shared, foundationScope)
    const held = await take(store)

    if (held === undefined) return false

    const stop = keep(store, held)

    try {
      await run()
    }
    finally {
      stop()
    }

    return true
  }
}
