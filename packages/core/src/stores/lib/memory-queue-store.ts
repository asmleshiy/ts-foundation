import { memoryKey } from './memory-key'
import {
  QueueAckArgs,
  QueueClaimArgs,
  QueueEntry,
  QueueExtendArgs,
  QueuePushArgs,
  QueueStore,
} from './types'

type Item = {
  claimed_until: number
  id: string
  value: string
}

/**
 * @description A `QueueStore` in the memory of one process, for tests, local runs and single-pod setups.
 */
export class MemoryQueueStore implements QueueStore {

  private readonly queues: Map<string, Item[]> = new Map()

  async push ({ key, values }: QueuePushArgs): Promise<void> {
    const id = memoryKey(key)
    const items = values.map(value => ({
      claimed_until: 0,
      id: crypto.randomUUID(),
      value,
    }))

    this.queues.set(id, [...this.queues.get(id) ?? [], ...items])
  }

  async claim ({ key, limit, ttl_ms }: QueueClaimArgs): Promise<QueueEntry[]> {
    const now = Date.now()
    const claimed = (this.queues.get(memoryKey(key)) ?? [])
      .filter(item => item.claimed_until <= now)
      .slice(0, limit)

    return claimed.map(item => {
      item.claimed_until = now + ttl_ms

      return {
        id: item.id,
        value: item.value,
      }
    })
  }

  async extend ({ ids, key, ttl_ms }: QueueExtendArgs): Promise<void> {
    const extended = new Set(ids)
    const claimed_until = Date.now() + ttl_ms

    this.queues.get(memoryKey(key))?.forEach(item => {
      if (extended.has(item.id)) item.claimed_until = claimed_until
    })
  }

  async ack ({ ids, key }: QueueAckArgs): Promise<void> {
    const id = memoryKey(key)
    const acked = new Set(ids)
    const left = (this.queues.get(id) ?? []).filter(item => !acked.has(item.id))

    if (left.length) this.queues.set(id, left)
    else this.queues.delete(id)
  }

}
