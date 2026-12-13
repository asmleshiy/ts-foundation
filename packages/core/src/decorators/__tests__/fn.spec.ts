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

import { Fn } from '..'
import { OperationAbortedIssue, OperationCanceledIssue } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryCacheStore, MemoryQueueStore } from '../../stores'

type Send = (entries: string[]) => Promise<void>

type Load = () => Promise<string>

const PER_MS = 1_000

describe('Fn', () => {

  let body: Mock
  let value: string
  let entries: string[]
  let error: Error
  let gate: Promise<void>
  let release: () => void

  const send: Send = async function send (this: unknown, batch: string[]): Promise<void> {
    body(this, batch)
  }

  const load: Load = async function load (this: unknown): Promise<string> {
    return body(this)
  }

  const blocked: Load = async function blocked (this: unknown): Promise<string> {
    body(this)
    await gate

    return value
  }

  beforeEach(() => {
    vi.useFakeTimers()
    body = vi.fn()
    value = faker.string.alpha(10)
    entries = [faker.string.alpha(5), faker.string.alpha(5)]
    error = new Error(faker.lorem.sentence())
    gate = new Promise(resolve => { release = resolve })
  })

  afterEach(async () => {
    release()
    await TsFoundation.dispose()
    TsFoundation.reset()
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when a function is wrapped', () => {

      it.each<[string, (fn: Send) => Send]>([
        ['Bulk', Fn.Bulk<string>({ per_ms: PER_MS })],
        ['Concurrency', Fn.Concurrency({ limit: 1 })],
        ['Delay', Fn.Delay({ delay_ms: PER_MS })],
        ['Filter', Fn.Filter({ if: () => true })],
        ['HashTable', Fn.HashTable()],
        ['Instance', Fn.Instance()],
        ['Once', Fn.Once()],
        ['Retry', Fn.Retry()],
        ['Single', Fn.Single()],
        ['Throttle', Fn.Throttle()],
        ['Timeout', Fn.Timeout({ timeout_ms: 2 * PER_MS })],
        ['TryCatch', Fn.TryCatch()],
      ])('should keep its name with %s', (_name, factory) => {
        // When:
        const sut = factory(send)

        // Then:
        expect(sut.name).toBe('send')
        expect(sut).not.toBe(send)
      })

      it.each<[string, (fn: Send) => Send]>([
        ['Bulk', Fn.Bulk<string>({ per_ms: PER_MS })],
        ['Concurrency', Fn.Concurrency({ limit: 1 })],
        ['Delay', Fn.Delay({ delay_ms: PER_MS })],
        ['Filter', Fn.Filter({ if: () => true })],
        ['HashTable', Fn.HashTable()],
        ['Instance', Fn.Instance()],
        ['Once', Fn.Once()],
        ['Retry', Fn.Retry()],
        ['Single', Fn.Single()],
        ['Throttle', Fn.Throttle()],
        ['Timeout', Fn.Timeout({ timeout_ms: 2 * PER_MS })],
        ['TryCatch', Fn.TryCatch()],
      ])('should pass this and the arguments to it with %s', async (_name, factory) => {
        // Given:
        const self = { id: faker.string.uuid() }
        const sut = factory(send)

        // When:
        const call = sut.call(self, entries)

        await vi.advanceTimersByTimeAsync(PER_MS)
        await call

        // Then:
        expect(body).toHaveBeenCalledExactlyOnceWith(self, entries)
      })

    })

    describe('when the wrapper is called with different this', () => {

      it('should share one Instance result', async () => {
        // Given:
        body.mockResolvedValue(value)

        const sut = Fn.Instance()(load)

        // When:
        await sut.call({})
        const result = await sut.call({})

        // Then:
        expect(result).toBe(value)
        expect(body).toHaveBeenCalledOnce()
      })

      it('should share one HashTable cache', async () => {
        // Given:
        const lookup = vi.fn(async (key: string): Promise<string> => key)
        const sut = Fn.HashTable()(lookup)

        // When:
        await sut.call({}, value)
        await sut.call({}, value)

        // Then:
        expect(lookup).toHaveBeenCalledOnce()
      })

      it('should run Once once', async () => {
        // Given:
        const sut = Fn.Once()(send)

        // When:
        await sut.call({}, entries)
        await sut.call({}, entries)

        // Then:
        expect(body).toHaveBeenCalledOnce()
      })

      it('should skip a Single call while another runs', async () => {
        // Given:
        const sut = Fn.Single({ error: true })(blocked)

        void sut.call({})

        // When:
        const skipped = sut.call({})

        // Then:
        await expect(skipped).rejects.toBeInstanceOf(OperationAbortedIssue)
      })

      it('should send Bulk entries in one batch', async () => {
        // Given:
        const sut = Fn.Bulk<string>({ per_ms: PER_MS })(send)
        const first = faker.string.alpha(5)
        const second = faker.string.alpha(5)

        // When:
        const calls = Promise.all([sut.call({}, [first]), sut.call({}, [second])])

        await vi.advanceTimersByTimeAsync(PER_MS)
        await calls

        // Then:
        expect(body).toHaveBeenCalledExactlyOnceWith(expect.anything(), [first, second])
      })

    })

    describe('when one function is wrapped twice', () => {

      it('should give each wrapper its own state', async () => {
        // Given:
        body.mockResolvedValue(value)

        const sut = Fn.Instance()(load)
        const other = Fn.Instance()(load)

        // When:
        await sut()
        await other()

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
      })

    })

    describe('when wrappers are nested', () => {

      it('should run the outer wrapper around the inner one', async () => {
        // Given:
        body.mockRejectedValue(error)

        const sut = Fn.TryCatch({ resolve: () => value })(Fn.Retry({
          count: 1,
          delay_ms: 0,
        })(load))

        // When:
        const result = sut()

        await vi.advanceTimersByTimeAsync(0)

        // Then:
        await expect(result).resolves.toBe(value)
        expect(body).toHaveBeenCalledTimes(2)
      })

    })

    describe('when TryCatch resolves', () => {

      it('should hand resolve the arguments of the call', async () => {
        // Given:
        const find = vi.fn(async (key: string, page: number): Promise<string> => {
          throw new Error(`${ key }${ page }`)
        })
        const sut = Fn.TryCatch({ resolve: (e, key: string, page: number) => `${ key }:${ page }` })(find)

        // When:
        const result = await sut(value, 2)

        // Then:
        expect(result).toBe(`${ value }:2`)
      })

    })

    describe('when a shared mode is used', () => {

      it('should keep the result in the registered store', async () => {
        // Given:
        const cache = new MemoryCacheStore()
        const set = vi.spyOn(cache, 'set')

        TsFoundation.setStore({ cache })
        body.mockResolvedValue(value)

        const sut = Fn.Instance({
          shared: 'fn.load',
          ttl_ms: PER_MS,
        })(load)

        // When:
        await sut()

        // Then:
        expect(set).toHaveBeenCalledOnce()
      })

    })

  })

  describe('edge cases', () => {

    describe('when the wrapper is disposed', () => {

      it('should cancel the queued Concurrency calls of that wrapper only', async () => {
        // Given:
        const sut = Fn.Concurrency({ limit: 1 })(blocked)
        const other = Fn.Concurrency({ limit: 1 })(blocked)

        void sut()
        void other()

        const queued = sut()
        const kept = other()
        const canceled = expect(queued).rejects.toBeInstanceOf(OperationCanceledIssue)

        // When:
        await TsFoundation.dispose(sut)

        // Then:
        await canceled
        release()
        await expect(kept).resolves.toBe(value)
      })

      it('should send the Bulk buffer', async () => {
        // Given:
        const sut = Fn.Bulk<string>({ per_ms: PER_MS })(send)
        const call = sut(entries)

        // When:
        await TsFoundation.dispose(sut)

        // Then:
        await call
        expect(body).toHaveBeenCalledExactlyOnceWith(undefined, entries)
      })

      it('should stop the shared Bulk timer', async () => {
        // Given:
        const queue = new MemoryQueueStore()
        const claim = vi.spyOn(queue, 'claim')

        TsFoundation.setStore({ queue })

        const sut = Fn.Bulk<string>({
          per_ms: PER_MS,
          shared: 'fn.send',
        })(send)

        await sut(entries)

        // When:
        await TsFoundation.dispose(sut)
        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then:
        expect(claim).not.toHaveBeenCalled()
      })

    })

  })

})
