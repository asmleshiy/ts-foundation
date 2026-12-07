import { memoryKey } from './memory-key'
import { RateStore, RateTakeArgs, RateTakeResult } from './types'

type Window = {
  per_ms: number
  starts: number[]
}

/**
 * @description A `RateStore` in the memory of one process, for tests, local runs and single-pod setups.
 */
export class MemoryRateStore implements RateStore {

  private readonly windows: Map<string, Window> = new Map()

  async take ({ key, limit, per_ms }: RateTakeArgs): Promise<RateTakeResult> {
    const now = Date.now()

    this.prune(now)

    const id = memoryKey(key)
    const starts = this.windows.get(id)?.starts.filter(start => now - start < per_ms) ?? []

    if (starts.length < limit) {
      this.windows.set(id, {
        per_ms,
        starts: [...starts, now],
      })

      return {
        allowed: true,
        retry_in_ms: 0,
      }
    }

    const [oldest] = starts

    return {
      allowed: false,
      retry_in_ms: oldest === undefined ? per_ms : oldest + per_ms - now,
    }
  }

  private prune (now: number): void {
    this.windows.forEach(({ per_ms, starts }, id) => {
      if (starts.every(start => now - start >= per_ms)) this.windows.delete(id)
    })
  }

}
