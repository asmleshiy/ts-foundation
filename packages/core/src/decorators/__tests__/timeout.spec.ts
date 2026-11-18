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
import {
  OperationCanceledIssue,
  OperationTimedOutIssue,
  TypeFailure,
} from '../../exceptions'
import { TsFoundation } from '../../lifecycle'

const TIMEOUT_MS = 1_000

describe('Method.Timeout', () => {

  let body: Mock
  let log: Mock
  let value: string
  let error: Error
  let controller: AbortController
  let gate: Promise<void>
  let release: () => void

  class Target {

    @Method.Timeout({ timeout_ms: TIMEOUT_MS })
    async load (signal?: AbortSignal): Promise<string> {
      body(signal)
      await gate

      return value
    }

    @Method.Timeout({ timeout_ms: TIMEOUT_MS })
    @Method.Retry({
      count: 5,
      delay_ms: TIMEOUT_MS / 2,
    })
    async total (): Promise<string> {
      return body()
    }

    @Method.Retry({
      count: 1,
      delay_ms: 0,
    })
    @Method.Timeout({ timeout_ms: TIMEOUT_MS })
    async attempt (): Promise<string> {
      body()
      await gate

      return value
    }

    @Method.TryCatch({ logging: true })
    @Method.Timeout({ timeout_ms: TIMEOUT_MS })
    async reported (): Promise<string> {
      body()
      await gate

      return value
    }

  }

  beforeEach(() => {
    vi.useFakeTimers()
    body = vi.fn()
    log = vi.fn()
    value = faker.string.alpha(10)
    error = new Error(faker.lorem.sentence())
    controller = new AbortController()
    gate = new Promise(resolve => { release = resolve })
  })

  afterEach(async () => {
    release()
    await TsFoundation.dispose()
    TsFoundation.setup({ logger: undefined })
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when the method settles in time', () => {

      it('should resolve with its result', async () => {
        // Given:
        const sut = new Target().load()

        // When:
        release()

        // Then:
        await expect(sut).resolves.toBe(value)
      })

      it('should leave no timer behind', async () => {
        // Given:
        const sut = new Target().load()

        // When:
        release()
        await sut

        // Then:
        expect(vi.getTimerCount()).toBe(0)
      })

      it('should reject with its error', async () => {
        // Given:
        const sut = Fn.Timeout({ timeout_ms: TIMEOUT_MS })(async (): Promise<string> => body())

        body.mockRejectedValue(error)

        // When:
        const call = sut()

        // Then:
        await expect(call).rejects.toBe(error)
      })

    })

    describe('when the method has not settled in time', () => {

      it('should reject with OperationTimedOutIssue', async () => {
        // Given:
        const sut = new Target().load()
        const timedOut = expect(sut).rejects.toBeInstanceOf(OperationTimedOutIssue)

        // When:
        await vi.advanceTimersByTimeAsync(TIMEOUT_MS)

        // Then:
        await timedOut
      })

      it('should not reject before timeout_ms', async () => {
        // Given:
        const sut = new Target().load()

        // When:
        await vi.advanceTimersByTimeAsync(TIMEOUT_MS - 1)
        release()

        // Then:
        await expect(sut).resolves.toBe(value)
      })

      it('should drop a later rejection of the method', async () => {
        // Given:
        const sut = Fn.Timeout({ timeout_ms: TIMEOUT_MS })(async (): Promise<string> => {
          await gate

          throw error
        })
        const call = sut()
        const timedOut = expect(call).rejects.toBeInstanceOf(OperationTimedOutIssue)

        await vi.advanceTimersByTimeAsync(TIMEOUT_MS)

        // When:
        release()

        // Then:
        await timedOut
      })

    })

    describe('when the arguments hold a signal', () => {

      it('should give the method a signal that aborts at the timeout', async () => {
        // Given:
        const sut = new Target().load(controller.signal)
        const timedOut = expect(sut).rejects.toBeInstanceOf(OperationTimedOutIssue)

        // When:
        await vi.advanceTimersByTimeAsync(TIMEOUT_MS)

        // Then:
        await timedOut
        expect(body).not.toHaveBeenCalledWith(controller.signal)
        expect(body).toHaveBeenCalledWith(expect.objectContaining({ aborted: true }))
      })

    })

  })

  describe('edge cases', () => {

    describe('when the caller aborts before the timeout', () => {

      it('should reject with OperationCanceledIssue', async () => {
        // Given:
        const sut = new Target().load(controller.signal)
        const canceled = expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)

        // When:
        controller.abort()

        // Then:
        await canceled
      })

    })

    describe('when the caller\'s signal has aborted before the call', () => {

      it('should reject without running the method', async () => {
        // Given:
        controller.abort()

        // When:
        const sut = new Target().load(controller.signal)

        // Then:
        await expect(sut).rejects.toBeInstanceOf(OperationCanceledIssue)
        expect(body).not.toHaveBeenCalled()
      })

    })

    describe('when Timeout is above Retry', () => {

      it('should limit the whole call and stop retrying at the timeout', async () => {
        // Given:
        body.mockRejectedValue(error)

        const sut = new Target().total()
        const timedOut = expect(sut).rejects.toBeInstanceOf(OperationTimedOutIssue)

        // When:
        await vi.advanceTimersByTimeAsync(5 * TIMEOUT_MS)

        // Then:
        await timedOut
        expect(body).toHaveBeenCalledTimes(2)
      })

    })

    describe('when Timeout is below Retry', () => {

      it('should limit each attempt and retry a timed-out one', async () => {
        // Given:
        const sut = new Target().attempt()
        const timedOut = expect(sut).rejects.toBeInstanceOf(OperationTimedOutIssue)

        // When:
        await vi.advanceTimersByTimeAsync(3 * TIMEOUT_MS)

        // Then:
        await timedOut
        expect(body).toHaveBeenCalledTimes(2)
      })

    })

    describe('when TryCatch is above it', () => {

      it('should report the timeout', async () => {
        // Given:
        TsFoundation.setup({ logger: { log } })

        const sut = new Target().reported()
        const timedOut = expect(sut).rejects.toBeInstanceOf(OperationTimedOutIssue)

        // When:
        await vi.advanceTimersByTimeAsync(TIMEOUT_MS)

        // Then:
        await timedOut
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: 'OperationTimedOutIssue' }))
      })

    })

  })

  describe('error paths', () => {

    describe('when timeout_ms is not positive', () => {

      it.each([0, -TIMEOUT_MS, Number.NaN])('should throw TypeFailure for %s', timeout_ms => {
        // Then:
        expect(() => Method.Timeout({ timeout_ms })).toThrow(TypeFailure)
      })

    })

    describe('when the method throws synchronously', () => {

      it('should reject with its error', async () => {
        // Given:
        const sut = Fn.Timeout({ timeout_ms: TIMEOUT_MS })((): Promise<string> => {
          throw error
        })

        // When:
        const call = sut()

        // Then:
        await expect(call).rejects.toBe(error)
        expect(vi.getTimerCount()).toBe(0)
      })

    })

  })

})
