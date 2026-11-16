import { isExpired, memoryKey } from './memory-key'
import {
  CacheDeleteArgs,
  CacheGetArgs,
  CacheSetArgs,
  CacheStore,
} from './types'

type CacheEntry = {
  expires_at: number
  value: string
}

/**
 * @description A `CacheStore` in the memory of one process, for tests, local runs and single-pod setups.
 */
export class MemoryCacheStore implements CacheStore {

  private readonly entries: Map<string, CacheEntry> = new Map()

  async delete ({ key }: CacheDeleteArgs): Promise<void> {
    this.entries.delete(memoryKey(key))
  }

  async get ({ key }: CacheGetArgs): Promise<string | undefined> {
    const id = memoryKey(key)
    const entry = this.entries.get(id)

    if (!entry) return undefined

    if (isExpired(entry.expires_at)) {
      this.entries.delete(id)

      return undefined
    }

    return entry.value
  }

  async set ({ key, ttl_ms, value }: CacheSetArgs): Promise<void> {
    this.entries.forEach((entry, id) => {
      if (isExpired(entry.expires_at)) this.entries.delete(id)
    })

    this.entries.set(memoryKey(key), {
      expires_at: ttl_ms === undefined ? Infinity : Date.now() + ttl_ms,
      value,
    })
  }

}
