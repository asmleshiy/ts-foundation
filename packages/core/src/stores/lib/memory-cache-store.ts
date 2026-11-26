import { isExpired, memoryKey } from './memory-key'
import {
  CacheDeleteArgs,
  CacheEntry,
  CacheGetArgs,
  CacheSetArgs,
  CacheStore,
} from './types'

type StoredValue = {
  expires_at: number
  value: string
}

/**
 * @description A `CacheStore` in the memory of one process, for tests, local runs and single-pod setups. Each
 * operation runs in one tick, so each is atomic.
 */
export class MemoryCacheStore implements CacheStore {

  private readonly entries: Map<string, StoredValue> = new Map()
  private readonly generations: Map<string, string> = new Map()

  async delete ({ key }: CacheDeleteArgs): Promise<void> {
    this.generations.set(key.name, String(Number(this.generationOf(key.name)) + 1))
    this.entries.delete(memoryKey(key))
  }

  async get ({ key }: CacheGetArgs): Promise<CacheEntry> {
    const generation = this.generationOf(key.name)
    const id = memoryKey(key)
    const entry = this.entries.get(id)

    if (!entry) return { generation }

    if (isExpired(entry.expires_at)) {
      this.entries.delete(id)

      return { generation }
    }

    return {
      generation,
      value: entry.value,
    }
  }

  async set ({ generation, key, ttl_ms, value }: CacheSetArgs): Promise<boolean> {
    if (generation !== undefined && generation !== this.generationOf(key.name)) return false

    this.entries.forEach((entry, id) => {
      if (isExpired(entry.expires_at)) this.entries.delete(id)
    })

    this.entries.set(memoryKey(key), {
      expires_at: ttl_ms === undefined ? Infinity : Date.now() + ttl_ms,
      value,
    })

    return true
  }

  private generationOf (name: string): string {
    return this.generations.get(name) ?? '0'
  }

}
