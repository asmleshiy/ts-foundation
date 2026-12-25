import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import {
  Broadcast,
  BroadcastChannel,
  Fn,
  Method,
} from '..'
import {
  BulkFailure,
  OperationTimedOutIssue,
  StoreFailure,
  UpstreamFailure,
  UpstreamUnavailableFailure,
} from '../../exceptions'
import { TelemetryEvent, TsFoundation } from '../../lifecycle'
import {
  MemoryBusStore,
  MemoryCacheStore,
  MemoryLockStore,
  MemoryQueueStore,
} from '../../stores'
import { sleep } from '../../utils'

import { RecordingTelemetry, recordingTelemetry } from './telemetry'

const PER_MS = 1_000
const SEND_MS = 50
const SETTLE_MS = 20
const TIMEOUT_MS = 100
const TTL_MS = 60_000
const WAIT_MS = 300

describe('the events of the decorators', () => {

  let body: Mock
  let recording: RecordingTelemetry
  let id: string
  let value: string
  let error: Error

  beforeEach(() => {
    body = vi.fn()
    recording = recordingTelemetry()
    id = faker.string.uuid()
    value = faker.string.alpha(10)
    error = new Error(faker.lorem.sentence())
    body.mockResolvedValue(value)
    TsFoundation
      .setLogger({ logger: null })
      .setTelemetry({ telemetry: recording.telemetry })
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    TsFoundation.reset()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('with fake timers', () => {

    beforeEach(() => {
      vi.useFakeTimers()
    })

    describe('Method.Retry', () => {

      class Target {

        @Method.Retry({
          count: 3,
          delay_ms: 0,
        })
        async fetch (key: string): Promise<string> {
          return body(key)
        }

      }

      it('should record each retry with its attempt and the error before it', async () => {
        // Given:
        body
          .mockRejectedValueOnce(error)
          .mockRejectedValueOnce(error)

        const sut = new Target()

        // When:
        const result = sut.fetch(id)

        await vi.advanceTimersByTimeAsync(SETTLE_MS)

        // Then:
        await expect(result).resolves.toBe(value)
        expect(recording.events).toEqual([2, 3].map(attempt => ({
          attempt,
          decorator: 'Method.Retry',
          error,
          function: 'Target.fetch',
          name: 'retry',
          scope: 'global',
        })))
      })

      it('should record nothing for a call that succeeds at once', async () => {
        // Given:
        const sut = new Target()

        // When:
        await sut.fetch(id)

        // Then:
        expect(recording.events).toEqual([])
      })

    })

    describe('Method.Instance', () => {

      class Target {

        @Method.Instance()
        async token (): Promise<string> {
          return body()
        }

        @Method.Instance({
          shared: `target.token.${ faker.string.alpha(8) }`,
          ttl_ms: TTL_MS,
        })
        async shared (): Promise<string> {
          return body()
        }

      }

      it.each<[string, (target: Target) => Promise<string>, string]>([
        ['in memory', target => target.token(), 'Target.token'],
        ['in a cache store', target => target.shared(), 'Target.shared'],
      ])('should record a miss, a shared run and a hit %s, the first two in any order', async (_case, call, fn) => {
        // Given:
        TsFoundation.setStore({ cache: new MemoryCacheStore() })

        const sut = new Target()

        // When:
        await Promise.all([call(sut), call(sut)])
        await call(sut)

        // Then:
        expect(recording.events).toHaveLength(3)
        expect(recording.events).toEqual(expect.arrayContaining(['miss', 'shared', 'hit'].map(result => ({
          decorator: 'Method.Instance',
          function: fn,
          name: 'cache',
          result,
          scope: 'global',
        }))))
      })

    })

    describe('Method.HashTable', () => {

      class Target {

        @Method.HashTable()
        async find (key: string): Promise<string> {
          return body(key)
        }

        @Method.HashTable({
          shared: `target.find.${ faker.string.alpha(8) }`,
          ttl_ms: TTL_MS,
        })
        async shared (key: string): Promise<string> {
          return body(key)
        }

      }

      it.each<[string, (target: Target, key: string) => Promise<string>]>([
        ['in memory', (target, key) => target.find(key)],
        ['in a cache store', (target, key) => target.shared(key)],
      ])('should record a miss for new arguments and a hit for known ones %s', async (_case, call) => {
        // Given:
        TsFoundation.setStore({ cache: new MemoryCacheStore() })

        const sut = new Target()

        // When:
        await call(sut, id)
        await call(sut, id)
        await call(sut, faker.string.uuid())

        // Then:
        expect(recording.events).toEqual(['miss', 'hit', 'miss'].map(result => expect.objectContaining({
          decorator: 'Method.HashTable',
          name: 'cache',
          result,
        })))
      })

    })

    describe('Method.Throttle', () => {

      it('should record how long each call waited to start', async () => {
        // Given:
        const sut = Fn.Throttle({
          limit: 1,
          per_ms: PER_MS,
          timeout_ms: 2 * PER_MS,
        })(async function load (key: string): Promise<string> {
          return body(key)
        })

        // When:
        const results = Promise.all([sut(id), sut(id)])

        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then:
        await expect(results).resolves.toEqual([value, value])
        expect(recording.events).toEqual([0, PER_MS].map(wait_ms => ({
          decorator: 'Method.Throttle',
          function: 'load',
          name: 'throttled',
          scope: 'global',
          wait_ms,
        })))
      })

    })

    describe('Method.Concurrency', () => {

      it('should record how long each call waited for a slot', async () => {
        // Given:
        const sut = Fn.Concurrency({ limit: 1 })(async function load (key: string): Promise<string> {
          await sleep(PER_MS)

          return body(key)
        })

        // When:
        const results = Promise.all([sut(id), sut(id)])

        await vi.advanceTimersByTimeAsync(2 * PER_MS)

        // Then:
        await expect(results).resolves.toEqual([value, value])
        expect(recording.events).toEqual([0, PER_MS].map(wait_ms => ({
          decorator: 'Method.Concurrency',
          function: 'load',
          name: 'admitted',
          scope: 'global',
          wait_ms,
        })))
      })

    })

    describe('Method.Single', () => {

      it('should record a call skipped while another runs', async () => {
        // Given:
        const sut = Fn.Single()(async function pull (): Promise<string | undefined> {
          await sleep(SEND_MS)

          return body()
        })

        // When:
        const results = Promise.all([sut(), sut()])

        await vi.advanceTimersByTimeAsync(SEND_MS)

        // Then:
        await expect(results).resolves.toEqual([value, undefined])
        expect(recording.events).toEqual([{
          decorator: 'Method.Single',
          function: 'pull',
          name: 'skipped',
          scope: 'global',
        }])
      })

      it('should record how long a shared call waited for its lease', async () => {
        // Given:
        const lock = new MemoryLockStore()
        const acquire = lock.acquire.bind(lock)

        vi.spyOn(lock, 'acquire').mockImplementation(async args => {
          await sleep(WAIT_MS)

          return acquire(args)
        })
        TsFoundation.setStore({ lock })

        class Target {

          @Method.Single({ shared: `pull.${ faker.string.alpha(8) }` })
          async pull (): Promise<string | undefined> {
            return body()
          }

        }

        const sut = new Target()

        // When:
        const result = sut.pull()

        await vi.advanceTimersByTimeAsync(WAIT_MS)

        // Then:
        await expect(result).resolves.toBe(value)
        expect(recording.events).toEqual([{
          decorator: 'Method.Single',
          function: 'Target.pull',
          name: 'locked',
          scope: 'global',
          wait_ms: WAIT_MS,
        }])
      })

      it('should record a shared call skipped when another process holds the lease', async () => {
        // Given:
        const shared = `pull.${ faker.string.alpha(8) }`
        const lock = new MemoryLockStore()

        await lock.acquire({
          key: { name: shared },
          ttl_ms: TTL_MS,
        })
        TsFoundation.setStore({ lock })

        const sut = Fn.Single({ shared })(async function pull (): Promise<string | undefined> {
          return body()
        })

        // When:
        const result = await sut()

        // Then:
        expect(result).toBeUndefined()
        expect(recording.events).toEqual([expect.objectContaining({ name: 'skipped' })])
      })

    })

    describe('Method.Bulk', () => {

      class Target {

        @Method.Bulk<string>({ amount: 2 })
        async send (entries: string[]): Promise<void> {
          await sleep(SEND_MS)
          await body(entries)
        }

      }

      it('should record a sent batch with its size and send time', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = sut.send([id, value])

        await vi.advanceTimersByTimeAsync(SEND_MS)

        // Then:
        await expect(result).resolves.toBeUndefined()
        expect(recording.events).toEqual([{
          decorator: 'Method.Bulk',
          duration_ms: SEND_MS,
          function: 'Target.send',
          name: 'bulk.sent',
          scope: 'global',
          size: 2,
        }])
      })

      it('should record the error of a batch that failed', async () => {
        // Given:
        body.mockRejectedValue(error)

        const sut = new Target()

        // When:
        const result = sut.send([id, value])
        const settled = expect(result).rejects.toBe(error)

        await vi.advanceTimersByTimeAsync(SEND_MS)

        // Then:
        await settled
        expect(recording.events).toEqual([expect.objectContaining({
          error,
          name: 'bulk.sent',
        })])
      })

      it('should record a batch sent from the queue store', async () => {
        // Given:
        TsFoundation.setStore({ queue: new MemoryQueueStore() })

        const sut = Fn.Bulk<string>({
          amount: 2,
          shared: `events.${ faker.string.alpha(8) }`,
        })(async function send (entries: string[]): Promise<void> {
          await body(entries)
        })

        // When:
        await sut([id, value])

        // Then:
        await vi.waitFor(() => expect(recording.events).toEqual([{
          decorator: 'Method.Bulk',
          duration_ms: 0,
          function: 'send',
          name: 'bulk.sent',
          scope: 'global',
          size: 2,
        }]))
      })

    })

    describe('Method.Timeout', () => {

      it('should record a deadline reached', async () => {
        // Given:
        const sut = Fn.Timeout({ timeout_ms: TIMEOUT_MS })(async function hang (): Promise<void> {
          await new Promise(() => undefined)
        })

        // When:
        const result = sut()
        const settled = expect(result).rejects.toBeInstanceOf(OperationTimedOutIssue)

        await vi.advanceTimersByTimeAsync(TIMEOUT_MS)

        // Then:
        await settled
        expect(recording.events).toEqual([{
          decorator: 'Method.Timeout',
          function: 'hang',
          name: 'timeout',
          scope: 'global',
          timeout_ms: TIMEOUT_MS,
        }])
      })

    })

  })

  describe('Method.Split', () => {

    const BAD = 3

    let send: Mock<(entries: number[]) => Promise<void>>
    let refused: UpstreamFailure

    class Target {

      @Method.Split<number>({
        rejected: () => undefined,
        retry: { where: [UpstreamUnavailableFailure] },
        where: [UpstreamFailure],
      })
      async send (entries: number[]): Promise<void> {
        await send(entries)
      }

      @Method.Split<number>({
        max_calls: 1,
        rejected: () => undefined,
        where: [UpstreamFailure],
      })
      async capped (entries: number[]): Promise<void> {
        await send(entries)
      }

    }

    const split = (reason: 'halved' | 'retried', size: number, e: unknown): TelemetryEvent => ({
      decorator: 'Method.Split',
      error: e,
      function: 'Target.send',
      name: 'split',
      reason,
      scope: 'global',
      size,
    })

    const rejectedOf = (
      fn: string,
      reason: 'failed' | 'max_calls',
      size: number,
      e: unknown,
    ): TelemetryEvent => ({
      decorator: 'Method.Split',
      error: e,
      function: `Target.${ fn }`,
      name: 'split.rejected',
      reason,
      scope: 'global',
      size,
    })

    beforeEach(() => {
      send = vi.fn()
      refused = new UpstreamFailure({ args: { status: 400 } })
      send.mockImplementation(async entries => {
        if (entries.includes(BAD)) throw refused
      })
    })

    it('should record each part halved and the bad entry rejected', async () => {
      // Given:
      const sut = new Target()

      // When:
      await sut.send([0, 1, 2, BAD])

      // Then:
      expect(recording.events).toEqual([
        split('halved', 4, refused),
        split('halved', 2, refused),
        rejectedOf('send', 'failed', 1, refused),
      ])
    })

    it('should record the entries a BulkFailure marks to retry, and those it refuses', async () => {
      // Given:
      const busy = new UpstreamUnavailableFailure()
      const failure = new BulkFailure({
        args: {
          failed: [{ index: 0, issue: busy }, { index: 1, issue: busy }, { index: 2, issue: refused }],
        },
      })

      send.mockReset()
      send
        .mockRejectedValueOnce(failure)
        .mockResolvedValueOnce(undefined)

      const sut = new Target()

      // When:
      await sut.send([0, 1, 2, 4])

      // Then:
      expect(recording.events).toEqual([
        split('retried', 2, failure),
        rejectedOf('send', 'failed', 1, refused),
      ])
    })

    it('should record each part left unsent at max_calls', async () => {
      // Given:
      const sut = new Target()

      // When:
      await sut.capped([0, 1, 2, BAD])

      // Then:
      expect(recording.events).toEqual([
        { ...split('halved', 4, refused), function: 'Target.capped' },
        rejectedOf('capped', 'max_calls', 2, refused),
        rejectedOf('capped', 'max_calls', 2, refused),
      ])
    })

    it('should record nothing for a batch taken at once', async () => {
      // Given:
      const sut = new Target()

      // When:
      await sut.send([0, 1, 2])

      // Then:
      expect(recording.events).toEqual([])
    })

    it('should record nothing in a scope without a telemetry hook', async () => {
      // Given:
      TsFoundation.setTelemetry({ telemetry: null })

      const sut = new Target()

      // When:
      await sut.send([0, 1, 2, BAD])

      // Then:
      expect(recording.events).toEqual([])
    })

  })

  describe('Method.Broadcast and Method.BroadcastListener', () => {

    let bus: MemoryBusStore
    let channel: BroadcastChannel<string>

    beforeEach(() => {
      bus = new MemoryBusStore()
      channel = Broadcast.channel<string>(`events.${ faker.string.alpha(10) }`)
      TsFoundation.setStore({ bus })
    })

    it('should record a message published, one received and one handled', async () => {
      // Given:
      Fn.BroadcastListener({ channel })(function welcome (message: string): void {
        body(message)
      })

      await sleep(SETTLE_MS)

      const sut = Fn.Broadcast({ channel })(async function create (): Promise<string> {
        return value
      })

      // When:
      await sut()

      // Then:
      await vi.waitFor(() => expect(recording.events).toEqual([
        {
          channel: channel.name,
          decorator: 'Method.BroadcastListener',
          function: 'welcome',
          name: 'broadcast.received',
          scope: 'global',
        },
        {
          channel: channel.name,
          decorator: 'Method.Broadcast',
          function: 'create',
          name: 'broadcast.published',
          scope: 'global',
        },
        {
          channel: channel.name,
          decorator: 'Method.BroadcastListener',
          function: 'welcome',
          name: 'broadcast.handled',
          result: 'ok',
          scope: 'global',
        },
      ]))
    })

    it('should record nothing for a message that is not an envelope', async () => {
      // Given:
      Fn.BroadcastListener({ channel })(function welcome (message: string): void {
        body(message)
      })

      await sleep(SETTLE_MS)

      // When:
      await bus.publish({
        channel: channel.name,
        message: faker.lorem.word(),
      })
      await sleep(SETTLE_MS)

      // Then:
      expect(body).not.toHaveBeenCalled()
      expect(recording.events).toEqual([])
    })

    it('should record no broadcast.published when publishing fails, only the reported StoreFailure', async () => {
      // Given:
      vi.spyOn(bus, 'publish').mockRejectedValue(error)

      const sut = Fn.Broadcast({ channel })(async function create (): Promise<string> {
        return value
      })

      // When:
      const result = await sut()

      // Then:
      expect(result).toBe(value)
      expect(recording.events).toEqual([{
        code: new StoreFailure().code,
        decorator: 'Method.Broadcast',
        error: StoreFailure.name,
        function: 'create',
        level: 'error',
        name: 'issue.reported',
        scope: 'global',
      }])
    })

  })

})
