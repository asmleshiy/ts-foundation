
import { Method } from '@ts-foundation/core/decorators'
import { Telemetry, TsFoundation } from '@ts-foundation/core/lifecycle'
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

  bareSync (key: string): string {
    return key
  }

  @Method.Instance()
  cached (key: string): string {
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

  test('caching a sync method', { timeout: BENCH_TIMEOUT_MS }, async ({ bench }) => {
    await bench.compare(
      bench('bare', () => target.bareSync(KEY)),
      bench('Instance, a hit', () => target.cached(KEY)),
    )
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
