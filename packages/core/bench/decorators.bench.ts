
import { Method } from '@ts-foundation/core/decorators'
import { Telemetry, TsFoundation } from '@ts-foundation/core/lifecycle'
import { MemoryCacheStore } from '@ts-foundation/core/stores'
import {
  afterAll,
  beforeAll,
  describe,
  test,
} from 'vitest'

const BENCH_TIMEOUT_MS = 60_000
const KEY = 'key'
const BATCH = 100
const SIGNAL = new AbortController().signal
const GROUPS = Array.from({ length: 1_000 }, (_, index) => `group-${ index }`)
const MISS = 'miss'
const SHARED = 'bench.find'

const noopTelemetry: Telemetry = {
  event: () => undefined,
  ids: () => undefined,
  inject: () => undefined,
  span: (_args, run) => run({ end: () => undefined }),
}

class Target {

  async bare (key: string): Promise<string> {
    return key
  }

  @Method.Trace()
  async traced (key: string): Promise<string> {
    return key
  }

  @Method.Retry({
    count: 3,
    delay_ms: 10,
  })
  async retried (key: string): Promise<string> {
    return key
  }

  @Method.Timeout({ timeout_ms: 1_000 })
  async limited (key: string): Promise<string> {
    return key
  }

  @Method.Timeout({ timeout_ms: 1_000 })
  async limitedWith (key: string, signal?: AbortSignal): Promise<string> {
    return signal ? key : ''
  }

  @Method.TryCatch()
  async caught (key: string): Promise<string> {
    return key
  }

  @Method.Filter({ if: (key: string) => key === KEY })
  async filtered (key: string): Promise<string | undefined> {
    return key
  }

  @Method.Return({ of: (value: string) => value })
  async returned (key: string): Promise<string> {
    return key
  }

  @Method.Trace()
  @Method.Retry({
    count: 3,
    delay_ms: 10,
  })
  @Method.Timeout({ timeout_ms: 1_000 })
  @Method.TryCatch()
  async stacked (key: string): Promise<string> {
    return key
  }

  @Method.Throttle({
    limit: Number.MAX_SAFE_INTEGER,
    per_ms: 1,
  })
  async throttled (key: string): Promise<string> {
    return key
  }

  @Method.Throttle({
    by: (key: string) => key,
    limit: Number.MAX_SAFE_INTEGER,
    per_ms: 1,
  })
  async throttledBy (key: string): Promise<string> {
    return key
  }

  @Method.Concurrency({ limit: Number.MAX_SAFE_INTEGER })
  async concurrent (key: string): Promise<string> {
    return key
  }

  @Method.Concurrency({
    by: (key: string) => key,
    limit: Number.MAX_SAFE_INTEGER,
  })
  async concurrentBy (key: string): Promise<string> {
    return key
  }

  bareSync (key: string): string {
    return key
  }

  @Method.Instance()
  cached (key: string): string {
    return key
  }

  @Method.Instance({ ttl_ms: 60_000 })
  expiring (key: string): string {
    return key
  }

  @Method.HashTable({ ttl_ms: 60_000 })
  found (key: string): string {
    return key
  }

  @Method.HashTable({
    by: (key: string) => key,
    shared: SHARED,
    ttl_ms: 60_000,
  })
  async sharedFind (key: string): Promise<string> {
    return key
  }

}

describe('the decorators', () => {

  const target = new Target()

  test('wrapping an async method, without a telemetry hook', { timeout: BENCH_TIMEOUT_MS }, async ({ bench }) => {
    await bench.compare(
      bench('bare', () => target.bare(KEY)),
      bench('Trace', () => target.traced(KEY)),
      bench('Retry', () => target.retried(KEY)),
      bench('Timeout', () => target.limited(KEY)),
      bench('Timeout, the caller\'s signal', () => target.limitedWith(KEY, SIGNAL)),
      bench('TryCatch', () => target.caught(KEY)),
      bench('Filter, a run', () => target.filtered(KEY)),
      bench('Filter, a skip', () => target.filtered(MISS)),
      bench('Return, a function', () => target.returned(KEY)),
      bench('Trace + Retry + Timeout + TryCatch', () => target.stacked(KEY)),
    )
  })

  test('running a batch of calls at once', { timeout: BENCH_TIMEOUT_MS }, async ({ bench }) => {
    const keys = Array.from({ length: BATCH }, () => KEY)

    await bench.compare(
      bench('bare', () => Promise.all(keys.map(key => target.bare(key)))),
      bench('Timeout', () => Promise.all(keys.map(key => target.limited(key)))),
    )
  })

  test('limiting calls that never wait', { timeout: BENCH_TIMEOUT_MS }, async ({ bench }) => {
    let next = 0

    const group = (): string => GROUPS[next++ % GROUPS.length] ?? KEY

    await bench.compare(
      bench('bare', () => target.bare(KEY)),
      bench('Throttle', () => target.throttled(KEY)),
      bench('Throttle, by, one group', () => target.throttledBy(KEY)),
      bench('Throttle, by, 1,000 groups', () => target.throttledBy(group())),
      bench('Concurrency', () => target.concurrent(KEY)),
      bench('Concurrency, by, one group', () => target.concurrentBy(KEY)),
      bench('Concurrency, by, 1,000 groups', () => target.concurrentBy(group())),
    )
  })

  test('caching a sync method', { timeout: BENCH_TIMEOUT_MS }, async ({ bench }) => {
    await bench.compare(
      bench('bare', () => target.bareSync(KEY)),
      bench('Instance, a hit', () => target.cached(KEY)),
      bench('Instance({ ttl_ms }), a hit', () => target.expiring(KEY)),
      bench('HashTable({ ttl_ms }), a hit', () => target.found(KEY)),
    )
  })

  test('caching in a shared CacheStore, in memory', { timeout: BENCH_TIMEOUT_MS }, async ({ bench }) => {
    const cache = new MemoryCacheStore()

    TsFoundation.setStore({ cache })
    await target.sharedFind(KEY)

    try {
      await bench.compare(
        bench('bare', () => target.bare(KEY)),
        bench('HashTable({ shared }), a hit', () => target.sharedFind(KEY)),
        bench('HashTable({ shared }), a miss, then a delete', async () => {
          await target.sharedFind(MISS)
          await cache.delete({
            key: {
              id: MISS,
              name: SHARED,
            },
          })
        }),
      )
    }
    finally {
      TsFoundation.reset()
    }
  })

  describe('with a no-op telemetry hook', () => {

    beforeAll(() => {
      TsFoundation.setTelemetry({ telemetry: noopTelemetry })
    })

    afterAll(() => {
      TsFoundation.reset()
    })

    test('wrapping an async method', { timeout: BENCH_TIMEOUT_MS }, async ({ bench }) => {
      await bench.compare(
        bench('bare', () => target.bare(KEY)),
        bench('Trace', () => target.traced(KEY)),
        bench('Trace + Retry + Timeout + TryCatch', () => target.stacked(KEY)),
      )
    })

  })

})
