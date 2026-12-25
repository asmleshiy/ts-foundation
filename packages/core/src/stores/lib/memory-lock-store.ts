import { isExpired, memoryKey } from './memory-key'
import {
  LockAcquireArgs,
  LockDeleteArgs,
  LockExtendArgs,
  LockReleaseArgs,
  LockStore,
} from './types'

type Lock = {
  expires_at: number
  token: string
}

/**
 * @description A `LockStore` in the memory of one process, for tests, local runs and single-pod setups.
 */
export class MemoryLockStore implements LockStore {

  private readonly locks: Map<string, Lock> = new Map()

  async acquire ({ key, ttl_ms }: LockAcquireArgs): Promise<string | undefined> {
    const id = memoryKey(key)
    const held = this.locks.get(id)

    if (held && !isExpired(held.expires_at)) return undefined

    const token = crypto.randomUUID()

    this.locks.set(id, {
      expires_at: Date.now() + ttl_ms,
      token,
    })

    return token
  }

  async delete ({ key }: LockDeleteArgs): Promise<void> {
    this.locks.delete(memoryKey(key))
  }

  async extend ({ key, token, ttl_ms }: LockExtendArgs): Promise<boolean> {
    const held = this.locks.get(memoryKey(key))

    if (!held || held.token !== token || isExpired(held.expires_at)) return false

    held.expires_at = Date.now() + ttl_ms

    return true
  }

  async release ({ key, token }: LockReleaseArgs): Promise<void> {
    const id = memoryKey(key)

    if (this.locks.get(id)?.token === token) this.locks.delete(id)
  }

}
