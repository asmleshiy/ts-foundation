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

import { Method } from '..'
import {
  OperationCanceledIssue,
  OperationThrottledIssue,
  StoreFailure,
  TypeFailure,
} from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryRateStore, RateTakeResult } from '../../stores'
import { SharedThrottleArgs } from '../lib/method.types'

const SHARED = 'target.rate'
const LIMIT = 2
const PER_MS = 1_000
const TIMEOUT_MS = 5_000
const SHORT_TIMEOUT_MS = 300

describe('Method.Throttle({ shared })', () => {

  let calls: Mock
  let rate: MemoryRateStore
  let value: string
  let error: Error

  /**
   * One process: each call declares the decorated methods anew, so their queues are their own while the
   * window lives in the store.
   */
  const podOf = () => {

    class Target {

      @Method.Throttle({
        limit: LIMIT,
        per_ms: PER_MS,
        shared: SHARED,
        timeout_ms: TIMEOUT_MS,
      })
      async rate (input: string): Promise<string> {
        calls(this, input)

        return input
      }

      @Method.Throttle({
        limit: LIMIT,
        per_ms: PER_MS,
        shared: SHARED,
        timeout_ms: SHORT_TIMEOUT_MS,
      })
      async short (input: string): Promise<string> {
        calls(this, input)

        return input
      }

      @Method.Throttle({
        limit: LIMIT,
        per_ms: PER_MS,
        shared: SHARED,
        timeout_ms: 0,
      })
      async noWait (input: string): Promise<string> {
        calls(this, input)

        return input
      }

      @Method.Throttle({
        by: (group: string) => group,
        limit: 1,
        per_ms: PER_MS,
        shared: SHARED,
        timeout_ms: 0,
      })
      async grouped (group: string, input: string): Promise<string> {
        calls(this, input)

        return input
      }

      @Method.Throttle({ shared: 'target.defaults' })
      async defaults (input: string): Promise<string> {
        calls(this, input)

        return input
      }

    }

    return new Target()
  }

  const flush = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0)

  const fire = (call: Promise<unknown>): void => {
    call.catch(() => undefined)
  }

  const fillWindow = async (): Promise<void> => {
    const other = podOf()

    await other.rate(faker.string.alpha(5))
    await other.rate(faker.string.alpha(5))
  }

  beforeEach(() => {
    vi.useFakeTimers()
    calls = vi.fn()
    rate = new MemoryRateStore()
    value = faker.string.alpha(10)
    error = new Error(faker.lorem.word())

    TsFoundation.setStore({ rate })
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    TsFoundation.reset()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when the shared window has room', () => {

      it('should run the method with its arguments and return its result', async () => {
        // Given:
        const pod = podOf()

        // When:
        const sut = await pod.rate(value)

        // Then:
        expect(sut).toBe(value)
        expect(calls).toHaveBeenCalledExactlyOnceWith(pod, value)
      })

      it('should take a start from the window of the shared key', async () => {
        // Given:
        const take = vi.spyOn(rate, 'take')

        // When:
        await podOf().rate(value)

        // Then:
        expect(take).toHaveBeenCalledExactlyOnceWith({
          key: { name: SHARED },
          limit: LIMIT,
          per_ms: PER_MS,
        })
      })

    })

    describe('when another process has filled the window', () => {

      it('should wait retry_in_ms and then start', async () => {
        // Given:
        await fillWindow()

        // When:
        const sut = podOf().rate(value)

        await vi.advanceTimersByTimeAsync(PER_MS - 1)

        // Then: still queued
        expect(calls).not.toHaveBeenCalledWith(expect.anything(), value)

        await vi.advanceTimersByTimeAsync(1)
        await expect(sut).resolves.toBe(value)
      })

      it('should ask the store only for the head of the queue', async () => {
        // Given:
        await fillWindow()

        const take = vi.spyOn(rate, 'take')
        const pod = podOf()

        // When:
        fire(pod.rate('a'))
        fire(pod.rate('b'))
        fire(pod.rate('c'))
        await flush()

        // Then:
        expect(take).toHaveBeenCalledOnce()
      })

      it('should start queued calls in call order', async () => {
        // Given:
        await fillWindow()

        const pod = podOf()

        // When:
        fire(pod.rate('c'))
        fire(pod.rate('d'))
        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then:
        expect(calls).toHaveBeenNthCalledWith(3, pod, 'c')
        expect(calls).toHaveBeenNthCalledWith(4, pod, 'd')
      })

    })

    describe('when by is given', () => {

      it('should count starts under the shared key with the group as id', async () => {
        // Given:
        const take = vi.spyOn(rate, 'take')

        // When:
        await podOf().grouped('a', value)

        // Then:
        expect(take).toHaveBeenCalledWith({
          key: {
            id: 'a',
            name: SHARED,
          },
          limit: 1,
          per_ms: PER_MS,
        })
      })

      it('should share the window of a group across processes', async () => {
        // Given: group a used its start in another process
        await podOf().grouped('a', faker.string.alpha(5))

        // When:
        const sut = podOf().grouped('a', value)

        // Then:
        await expect(sut).rejects.toBeInstanceOf(OperationThrottledIssue)
      })

      it('should keep the groups apart', async () => {
        // Given: group a used its start
        await podOf().grouped('a', faker.string.alpha(5))

        // When:
        const sut = podOf().grouped('b', value)

        // Then:
        await expect(sut).resolves.toBe(value)
      })

    })

  })

  describe('edge cases', () => {

    describe('when the call does not start within timeout_ms', () => {

      it('should throw OperationThrottledIssue', async () => {
        // Given:
        await fillWindow()

        // When:
        const settled = expect(podOf().short(value)).rejects.toBeInstanceOf(OperationThrottledIssue)

        await vi.advanceTimersByTimeAsync(SHORT_TIMEOUT_MS)

        // Then:
        await settled
        expect(calls).not.toHaveBeenCalledWith(expect.anything(), value)
      })

      it('should throw once the first take is denied with timeout_ms: 0', async () => {
        // Given:
        await fillWindow()

        // When:
        const sut = podOf().noWait(value)

        // Then:
        await expect(sut).rejects.toBeInstanceOf(OperationThrottledIssue)
      })

    })

    describe('when calls of one process arrive at once with timeout_ms: 0', () => {

      it('should start every call under the limit and throw over it', async () => {
        // Given:
        const pod = podOf()

        // When:
        const results = await Promise.allSettled([pod.noWait('a'), pod.noWait('b'), pod.noWait('c')])

        // Then: none waits behind a take in flight
        expect(results.map(({ status }) => status)).toEqual(['fulfilled', 'fulfilled', 'rejected'])
      })

    })

    describe('when a granted call timed out while its take was in flight', () => {

      it('should give the start to the next queued call', async () => {
        // Given: the head times out while its take hangs
        let grant: (result: RateTakeResult) => void = () => undefined

        const take = vi
          .spyOn(rate, 'take')
          .mockReturnValueOnce(new Promise(resolve => { grant = resolve }))
        const pod = podOf()
        const timedOut = expect(pod.short('a')).rejects.toBeInstanceOf(OperationThrottledIssue)

        await vi.advanceTimersByTimeAsync(SHORT_TIMEOUT_MS / 2)

        const sut = pod.short(value)

        await vi.advanceTimersByTimeAsync(SHORT_TIMEOUT_MS / 2)
        await timedOut

        // When:
        grant({
          allowed: true,
          retry_in_ms: 0,
        })

        // Then:
        await expect(sut).resolves.toBe(value)
        expect(take).toHaveBeenCalledOnce()
      })

    })

    describe('when the store denies with no retry_in_ms', () => {

      it('should wait before asking again', async () => {
        // Given:
        vi.spyOn(rate, 'take').mockResolvedValueOnce({
          allowed: false,
          retry_in_ms: 0,
        })

        // When:
        const sut = podOf().rate(value)

        await flush()

        // Then:
        expect(calls).not.toHaveBeenCalled()

        await vi.advanceTimersByTimeAsync(1)
        await expect(sut).resolves.toBe(value)
      })

    })

    describe('when limit and per_ms are not given', () => {

      it('should take with 100 starts per second', async () => {
        // Given:
        const take = vi.spyOn(rate, 'take')

        // When:
        await podOf().defaults(value)

        // Then:
        expect(take).toHaveBeenCalledExactlyOnceWith({
          key: { name: 'target.defaults' },
          limit: 100,
          per_ms: 1_000,
        })
      })

    })

    describe('when disposed', () => {

      it('should cancel the queued calls with OperationCanceledIssue', async () => {
        // Given:
        await fillWindow()

        const sut = podOf().rate(value)
        const settled = expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)

        await flush()

        // When:
        await TsFoundation.dispose()

        // Then:
        await settled
      })

      it('should ignore a take in flight', async () => {
        // Given: a take hangs
        let grant: (result: RateTakeResult) => void = () => undefined

        vi.spyOn(rate, 'take').mockReturnValueOnce(new Promise(resolve => { grant = resolve }))

        const settled = expect(podOf().rate(value)).rejects.toBeInstanceOf(OperationCanceledIssue)

        await flush()

        // When:
        await TsFoundation.dispose()
        grant({
          allowed: true,
          retry_in_ms: 0,
        })
        await settled
        await flush()

        // Then:
        expect(calls).not.toHaveBeenCalled()
      })

    })

  })

  describe('error paths', () => {

    describe('when the store fails', () => {

      it('should reject with StoreFailure without running', async () => {
        // Given:
        vi.spyOn(rate, 'take').mockRejectedValue(error)

        // When:
        const sut = podOf().rate(value)

        // Then:
        await expect(sut).rejects.toBeInstanceOf(StoreFailure)
        expect(calls).not.toHaveBeenCalled()
      })

      it('should carry the store error as its cause', async () => {
        // Given:
        vi.spyOn(rate, 'take').mockRejectedValue(error)

        // When:
        const sut = podOf().rate(value)

        // Then:
        await expect(sut).rejects.toMatchObject({ cause: error })
      })

      it('should reject only the call it asked for and let the next queued call ask', async () => {
        // Given: the head's take will fail, with a call queued behind it
        let fail: (reason: unknown) => void = () => undefined

        vi.spyOn(rate, 'take').mockReturnValueOnce(new Promise((_, reject) => { fail = reject }))

        const pod = podOf()
        const failed = expect(pod.rate('a')).rejects.toBeInstanceOf(StoreFailure)
        const sut = pod.rate(value)

        // When:
        fail(error)
        await failed

        // Then:
        await expect(sut).resolves.toBe(value)
      })

    })

    describe('when no store is registered', () => {

      it('should reject with TypeFailure without running', async () => {
        // Given:
        TsFoundation.setStore({ rate: undefined })

        // When:
        const sut = podOf().rate(value)

        // Then:
        await expect(sut).rejects.toBeInstanceOf(TypeFailure)
        expect(calls).not.toHaveBeenCalled()
      })

    })

    describe('when the args are invalid', () => {

      /**
       * Args the overloads reject at compile time, called past the types to check the runtime guard.
       */
      it.each<[string, Partial<SharedThrottleArgs>]>([
        ['an empty shared key', { shared: '' }],
      ])('should throw TypeFailure for %s', (_name, args) => {
        expect(() => Reflect.apply(Method.Throttle, undefined, [args])).toThrow(TypeFailure)
      })

    })

  })

})
