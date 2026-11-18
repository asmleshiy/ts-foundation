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

import { Fn, Method } from '..'
import { OperationCanceledIssue } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import {
  MemoryCacheStore,
  MemoryLockStore,
  MemoryQueueStore,
} from '../../stores'

type Options = {
  id: string
  signal?: AbortSignal
}

const DELAY_MS = 1_000
const POLL_MS = 500

describe('AbortSignal cancellation', () => {

  let body: Mock
  let value: string
  let id: string
  let reason: Error
  let controller: AbortController
  let gate: Promise<void>
  let release: () => void
  let lock: MemoryLockStore

  class Target {

    @Method.Retry({
      count: 2,
      delay_ms: DELAY_MS,
    })
    async retried (signal?: AbortSignal): Promise<string> {
      return body(signal)
    }

    @Method.Retry({
      count: 2,
      delay_ms: DELAY_MS,
    })
    async retriedWith (options: Options): Promise<string> {
      return body(options)
    }

    @Method.Delay({ delay_ms: DELAY_MS })
    async delayed (signal?: AbortSignal): Promise<string> {
      return body(signal)
    }

    @Method.Throttle({
      concurrency: 1,
      timeout_ms: 10 * DELAY_MS,
    })
    async throttled (signal?: AbortSignal): Promise<string> {
      body(signal)
      await gate

      return value
    }

    @Method.Single()
    async single (signal?: AbortSignal): Promise<string | undefined> {
      return body(signal)
    }

    @Method.BulkEmitter<string>({ per_ms: DELAY_MS })
    async send (entries: string[], signal?: AbortSignal): Promise<void> {
      body(entries, signal)
    }

    @Method.Once()
    async init (signal?: AbortSignal): Promise<void> {
      body(signal)
      await gate
    }

    @Method.Instance()
    async config (signal?: AbortSignal): Promise<string> {
      body(signal)
      await gate

      return value
    }

    @Method.HashTable()
    async find (options: Options): Promise<string> {
      body(options)
      await gate

      return options.id
    }

    @Method.HashTable({
      shared: 'target.find',
      ttl_ms: DELAY_MS,
    })
    async findShared (options: Options): Promise<string> {
      body(options)

      return options.id
    }

    @Method.Instance({
      shared: 'target.config',
      ttl_ms: DELAY_MS,
    })
    async configShared (signal?: AbortSignal): Promise<string> {
      body(signal)
      await gate

      return value
    }

    @Method.Once({ shared: 'target.init' })
    async initShared (signal?: AbortSignal): Promise<void> {
      body(signal)
      await gate
    }

    @Method.BulkEmitter<string>({ shared: 'target.send' })
    async sendShared (entries: string[], signal?: AbortSignal): Promise<void> {
      body(entries, signal)
    }

  }

  const fire = (call: Promise<unknown>): void => {
    call.catch(() => undefined)
  }

  beforeEach(() => {
    vi.useFakeTimers()
    body = vi.fn()
    value = faker.string.alpha(10)
    id = faker.string.uuid()
    reason = new Error(faker.lorem.word())
    controller = new AbortController()
    gate = new Promise(resolve => { release = resolve })
    lock = new MemoryLockStore()

    TsFoundation.setup({
      stores: {
        cache: new MemoryCacheStore(),
        lock,
        queue: new MemoryQueueStore(),
      },
    })
  })

  afterEach(async () => {
    release()
    await TsFoundation.dispose()
    TsFoundation.setup({
      stores: {
        cache: undefined,
        lock: undefined,
        queue: undefined,
      },
    })
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when the signal never aborts', () => {

      it('should run the method with the signal', async () => {
        // Given:
        body.mockResolvedValue(value)

        // When:
        const sut = await new Target().retried(controller.signal)

        // Then:
        expect(sut).toBe(value)
        expect(body).toHaveBeenCalledExactlyOnceWith(controller.signal)
      })

    })

    describe('when the signal has aborted before the call', () => {

      it.each<[string, (target: Target, signal: AbortSignal) => Promise<unknown>]>([
        ['Retry', (target, signal) => target.retried(signal)],
        ['Delay', (target, signal) => target.delayed(signal)],
        ['Throttle', (target, signal) => target.throttled(signal)],
        ['Single', (target, signal) => target.single(signal)],
        ['BulkEmitter', (target, signal) => target.send([value], signal)],
        ['Once', (target, signal) => target.init(signal)],
        ['Instance', (target, signal) => target.config(signal)],
        ['HashTable', (target, signal) => target.find({
          id,
          signal,
        })],
        ['a shared Instance', (target, signal) => target.configShared(signal)],
        ['a shared Once', (target, signal) => target.initShared(signal)],
        ['a shared BulkEmitter', (target, signal) => target.sendShared([value], signal)],
      ])('should reject with OperationCanceledIssue without running with %s', async (_name, call) => {
        // Given:
        controller.abort(reason)

        // When:
        const sut = call(new Target(), controller.signal)

        // Then:
        await expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)
        expect(body).not.toHaveBeenCalled()
      })

      it('should carry the signal\'s reason as cause', async () => {
        // Given:
        controller.abort(reason)

        // When:
        const sut = new Target().retried(controller.signal)

        // Then:
        await expect(sut).rejects.toMatchObject({ cause: reason })
      })

      it('should find the signal under signal in an object argument', async () => {
        // Given:
        controller.abort(reason)

        // When:
        const sut = new Target().retriedWith({
          id,
          signal: controller.signal,
        })

        // Then:
        await expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)
      })

    })

    describe('when Retry waits between attempts', () => {

      it('should reject at once and make no further attempt', async () => {
        // Given:
        body.mockRejectedValue(reason)

        const sut = new Target().retried(controller.signal)
        const settled = expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)

        await vi.advanceTimersByTimeAsync(0)

        // When:
        controller.abort(reason)

        // Then:
        await settled
        await vi.advanceTimersByTimeAsync(10 * DELAY_MS)
        expect(body).toHaveBeenCalledOnce()
      })

    })

    describe('when a Retry attempt fails after the signal aborted', () => {

      it('should reject with OperationCanceledIssue, not the attempt\'s error', async () => {
        // Given:
        body.mockImplementation(async () => {
          controller.abort(reason)
          throw new Error(faker.lorem.word())
        })

        // When:
        const sut = new Target().retried(controller.signal)

        // Then:
        await expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)
        expect(body).toHaveBeenCalledOnce()
      })

    })

    describe('when the last Retry attempt fails after the signal aborted', () => {

      it('should reject with OperationCanceledIssue, not the attempt\'s error', async () => {
        // Given:
        const sut = Fn.Retry({ count: 0 })(async (signal: AbortSignal): Promise<string> => {
          body(signal)
          controller.abort(reason)
          throw new Error(faker.lorem.word())
        })

        // When:
        const call = sut(controller.signal)

        // Then:
        await expect(call).rejects.toBeInstanceOf(OperationCanceledIssue)
      })

    })

    describe('when Delay waits', () => {

      it('should reject at once without running', async () => {
        // Given:
        const sut = new Target().delayed(controller.signal)
        const settled = expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)

        // When:
        controller.abort(reason)

        // Then:
        await settled
        await vi.advanceTimersByTimeAsync(DELAY_MS)
        expect(body).not.toHaveBeenCalled()
      })

    })

    describe('when a Throttle call waits in the queue', () => {

      it('should leave the queue and let the next call start', async () => {
        // Given: one call running, the aborted one and another queued
        const target = new Target()

        fire(target.throttled())

        const sut = target.throttled(controller.signal)
        const next = target.throttled()
        const settled = expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)

        // When:
        controller.abort(reason)
        await settled
        release()

        // Then:
        await expect(next).resolves.toBe(value)
        expect(body).not.toHaveBeenCalledWith(controller.signal)
      })

    })

  })

  describe('edge cases', () => {

    describe('when one of two callers of a shared run aborts', () => {

      it('should reject that caller only', async () => {
        // Given:
        const target = new Target()
        const sut = target.config(controller.signal)
        const other = target.config()
        const settled = expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)

        // When:
        controller.abort(reason)

        // Then:
        await settled
        release()
        await expect(other).resolves.toBe(value)
      })

      it('should not abort the signal the run received', async () => {
        // Given:
        const target = new Target()

        fire(target.config(controller.signal))
        fire(target.config())

        // When:
        controller.abort(reason)

        // Then:
        const [[received]] = body.mock.calls as [[AbortSignal]]

        expect(received).not.toBe(controller.signal)
        expect(received.aborted).toBe(false)
      })

    })

    describe('when one of two callers of a shared Instance aborts', () => {

      it('should reject that caller only', async () => {
        // Given:
        const target = new Target()
        const sut = target.configShared(controller.signal)
        const other = target.configShared()
        const settled = expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)

        // When:
        controller.abort(reason)

        // Then:
        await settled
        release()
        await expect(other).resolves.toBe(value)
      })

      it('should run with a signal of its own that stays open', async () => {
        // Given:
        const target = new Target()

        fire(target.configShared(controller.signal))
        fire(target.configShared())
        await vi.advanceTimersByTimeAsync(0)

        // When:
        controller.abort(reason)

        // Then:
        const [[received]] = body.mock.calls as [[AbortSignal]]

        expect(received).not.toBe(controller.signal)
        expect(received.aborted).toBe(false)
      })

    })

    describe('when one of two callers of a shared Once aborts', () => {

      it('should reject that caller only', async () => {
        // Given:
        const target = new Target()
        const sut = target.initShared(controller.signal)
        const other = target.initShared()
        const settled = expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)

        // When:
        controller.abort(reason)

        // Then:
        await settled
        release()
        await expect(other).resolves.toBeUndefined()
      })

      it('should reject a later caller that aborts while the starter waits', async () => {
        // Given: a fresh method, so no earlier run counts as done
        class Starter {

          @Method.Once({ shared: 'starter.init' })
          async init (signal?: AbortSignal): Promise<void> {
            body(signal)
            await gate
          }

        }

        const target = new Starter()
        const started = target.init()
        const sut = target.init(controller.signal)
        const settled = expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)

        // When:
        controller.abort(reason)

        // Then:
        await settled
        release()
        await expect(started).resolves.toBeUndefined()
      })

    })

    describe('when every caller waiting on another process\'s shared Once aborts', () => {

      it('should stop polling', async () => {
        // Given: another process holds the lock of a method no other test has run
        class Waiter {

          @Method.Once({ shared: 'waiter.init' })
          async init (signal?: AbortSignal): Promise<void> {
            body(signal)
          }

        }

        await lock.acquire({
          key: { name: 'waiter.init' },
          ttl_ms: 60 * DELAY_MS,
        })

        const acquire = vi.spyOn(lock, 'acquire')

        fire(new Waiter().init(controller.signal))
        await vi.advanceTimersByTimeAsync(POLL_MS / 2)

        // When:
        controller.abort(reason)
        await vi.advanceTimersByTimeAsync(3 * POLL_MS)

        // Then:
        expect(acquire).toHaveBeenCalledOnce()
      })

    })

    describe('when every caller of a shared run aborts', () => {

      it('should abort the signal the run received', async () => {
        // Given:
        const second = new AbortController()
        const target = new Target()

        fire(target.init(controller.signal))
        fire(target.init(second.signal))

        // When:
        controller.abort(reason)
        second.abort(reason)

        // Then:
        const [[received]] = body.mock.calls as [[AbortSignal]]

        expect(received.aborted).toBe(true)
      })

    })

    describe('when HashTable calls differ only in their signal', () => {

      it('should share one result', async () => {
        // Given:
        const target = new Target()

        release()
        await target.find({
          id,
          signal: controller.signal,
        })

        // When:
        const sut = await target.find({
          id,
          signal: new AbortController().signal,
        })

        // Then:
        expect(sut).toBe(id)
        expect(body).toHaveBeenCalledOnce()
      })

      it('should key a shared HashTable without the signal', async () => {
        // Given:
        const target = new Target()

        await target.findShared({
          id,
          signal: controller.signal,
        })

        // When:
        const sut = await target.findShared({
          id,
          signal: new AbortController().signal,
        })

        // Then:
        expect(sut).toBe(id)
        expect(body).toHaveBeenCalledOnce()
      })

    })

    describe('when the function form is used', () => {

      it('should cancel the wrapped function', async () => {
        // Given:
        const sut = Fn.Delay({ delay_ms: DELAY_MS })(async (signal: AbortSignal): Promise<string> => body(signal))
        const call = sut(controller.signal)
        const settled = expect(call).rejects.toBeInstanceOf(OperationCanceledIssue)

        // When:
        controller.abort(reason)

        // Then:
        await settled
        expect(body).not.toHaveBeenCalled()
      })

    })

  })

})
