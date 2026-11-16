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
import { OperationCanceledIssue, OperationThrottledIssue } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'

import { contextOf } from './context'

type Run = (this: object, value: string) => Promise<string>

const LIMIT = 2
const PER_MS = 1_000
const TIMEOUT_MS = 5_000
const SHORT_TIMEOUT_MS = 300

describe('Method.Throttle', () => {

  let calls: Mock
  let value: string
  let gate: Promise<void>
  let release: () => void

  const createTarget = () => {

    class Target {

      @Method.Throttle({
        limit: LIMIT,
        per_ms: PER_MS,
        timeout_ms: TIMEOUT_MS,
      })
      async rate (input: string): Promise<string> {
        calls(input)

        return input
      }

      @Method.Throttle({
        limit: LIMIT,
        per_ms: PER_MS,
        timeout_ms: TIMEOUT_MS,
      })
      async slow (input: string): Promise<string> {
        calls(input)
        await gate

        return input
      }

      @Method.Throttle({
        limit: LIMIT,
        per_ms: PER_MS,
        timeout_ms: SHORT_TIMEOUT_MS,
      })
      async short (input: string): Promise<string> {
        calls(input)

        return input
      }

      @Method.Throttle({
        limit: LIMIT,
        per_ms: PER_MS,
        timeout_ms: 0,
      })
      async noWait (input: string): Promise<string> {
        calls(input)

        return input
      }

      @Method.Throttle({
        concurrency: 1,
        limit: LIMIT,
        per_ms: PER_MS,
        timeout_ms: TIMEOUT_MS,
      })
      async serial (input: string): Promise<string> {
        calls(input)
        await gate

        return input
      }

      @Method.Throttle({ limit: 1 })
      async defaults (input: string): Promise<string> {
        calls(input)

        return input
      }

    }

    return Target
  }

  let Target: ReturnType<typeof createTarget>

  const flush = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0)

  const fire = (call: Promise<unknown>): void => {
    call.catch(() => undefined)
  }

  beforeEach(() => {
    vi.useFakeTimers()
    calls = vi.fn()
    value = faker.string.alpha(10)
    gate = new Promise(resolve => { release = resolve })
    Target = createTarget()
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  describe('when under the limit', () => {

    it('should start up to limit calls at once', async () => {
      // Given:
      const target = new Target()

      // When:
      const sut = Promise.all([target.rate(value), target.rate(value)])

      await flush()

      // Then:
      await expect(sut).resolves.toEqual([value, value])
      expect(calls).toHaveBeenCalledTimes(LIMIT)
    })

  })

  describe('when limit calls started within per_ms', () => {

    it('should queue the next call until the oldest start is per_ms old', async () => {
      // Given: the window is full
      const target = new Target()

      fire(target.rate('a'))
      fire(target.rate('b'))

      // When:
      const sut = target.rate(value)

      await vi.advanceTimersByTimeAsync(PER_MS - 1)

      // Then: still queued
      expect(calls).not.toHaveBeenCalledWith(value)

      await vi.advanceTimersByTimeAsync(1)
      await expect(sut).resolves.toBe(value)
    })

    it('should slide the window by start time', async () => {
      // Given: starts at 0 and 500 ms
      const target = new Target()

      fire(target.rate('a'))
      await vi.advanceTimersByTimeAsync(PER_MS / 2)
      fire(target.rate('b'))

      // When: two more calls at 500 ms
      fire(target.rate('c'))
      fire(target.rate('d'))

      // Then: c starts when a ages out, d when b does
      await vi.advanceTimersByTimeAsync(PER_MS / 2)
      expect(calls).toHaveBeenLastCalledWith('c')

      await vi.advanceTimersByTimeAsync(PER_MS / 2)
      expect(calls).toHaveBeenLastCalledWith('d')
    })

    it('should start queued calls in call order', async () => {
      // Given: the window is full
      const target = new Target()

      fire(target.rate('a'))
      fire(target.rate('b'))

      // When:
      fire(target.rate('c'))
      fire(target.rate('d'))
      await vi.advanceTimersByTimeAsync(PER_MS)

      // Then:
      expect(calls.mock.calls).toEqual([['a'], ['b'], ['c'], ['d']])
    })

    it('should count starts only, so a call starts while earlier ones still run', async () => {
      // Given: two calls started and still running
      const target = new Target()

      fire(target.slow('a'))
      fire(target.slow('b'))

      // When:
      fire(target.slow(value))
      await vi.advanceTimersByTimeAsync(PER_MS)

      // Then:
      expect(calls).toHaveBeenCalledWith(value)
    })

    it('should share the limit across instances', async () => {
      // Given: the window is full on instance a
      const a = new Target()
      const b = new Target()

      fire(a.rate('a'))
      fire(a.rate('b'))

      // When:
      fire(b.rate(value))
      await flush()

      // Then:
      expect(calls).not.toHaveBeenCalledWith(value)
    })

  })

  describe('when concurrency calls are running', () => {

    it('should queue the next call until a running call finishes', async () => {
      // Given: one call running
      const target = new Target()
      const first = target.serial('a')

      // When:
      const sut = target.serial(value)

      await flush()

      // Then: queued while a runs
      expect(calls).not.toHaveBeenCalledWith(value)

      release()
      await expect(first).resolves.toBe('a')
      await expect(sut).resolves.toBe(value)
    })

  })

  describe('when the call does not start within timeout_ms', () => {

    it('should throw OperationThrottledIssue', async () => {
      // Given: the window is full
      const target = new Target()

      fire(target.short('a'))
      fire(target.short('b'))

      // When:
      const sut = target.short(value)
      const settled = expect(sut).rejects.toBeInstanceOf(OperationThrottledIssue)

      await vi.advanceTimersByTimeAsync(SHORT_TIMEOUT_MS)

      // Then:
      await settled
      expect(calls).not.toHaveBeenCalledWith(value)
    })

    it('should leave the queue for later calls', async () => {
      // Given: a call timed out
      const target = new Target()

      fire(target.short('a'))
      fire(target.short('b'))

      const timedOut = expect(target.short('c')).rejects.toBeInstanceOf(OperationThrottledIssue)

      await vi.advanceTimersByTimeAsync(SHORT_TIMEOUT_MS)
      await timedOut

      // When: the window frees up
      await vi.advanceTimersByTimeAsync(PER_MS)

      const sut = await target.short(value)

      // Then:
      expect(sut).toBe(value)
    })

    it('should throw at once with timeout_ms: 0', async () => {
      // Given: the window is full
      const target = new Target()

      fire(target.noWait('a'))
      fire(target.noWait('b'))

      // When:
      const sut = target.noWait(value)

      // Then:
      await expect(sut).rejects.toBeInstanceOf(OperationThrottledIssue)
    })

  })

  describe('when per_ms and timeout_ms are not given', () => {

    it('should use a 1 second window and wait at most 500 ms', async () => {
      // Given: the window is full
      const target = new Target()

      fire(target.defaults('a'))

      // When:
      const sut = target.defaults(value)
      const settled = expect(sut).rejects.toBeInstanceOf(OperationThrottledIssue)

      await vi.advanceTimersByTimeAsync(500)

      // Then:
      await settled
      await vi.advanceTimersByTimeAsync(500)
      await expect(target.defaults(value)).resolves.toBe(value)
    })

  })

  describe('when TsFoundation.dispose is called', () => {

    it('should cancel queued calls and let the running one finish', async () => {
      // Given: one call running, one queued
      const target = new Target()
      const running = target.serial('a')
      const queued = target.serial(value)
      const canceled = expect(queued).rejects.toBeInstanceOf(OperationCanceledIssue)

      await flush()

      // When:
      await TsFoundation.dispose()

      // Then:
      await canceled
      release()
      await expect(running).resolves.toBe('a')
      expect(calls).not.toHaveBeenCalledWith(value)
    })

    it('should keep throttling later calls', async () => {
      // Given: the queue was canceled
      const target = new Target()

      fire(target.rate('a'))
      fire(target.rate('b'))
      fire(target.rate('c'))
      await TsFoundation.dispose()

      // When: the window frees up
      await vi.advanceTimersByTimeAsync(PER_MS)

      const sut = await target.rate(value)

      // Then:
      expect(sut).toBe(value)
    })

  })

  it('should keep the method name', () => {
    expect(new Target().rate.name).toBe('rate')
  })

  describe('when used as a standard decorator', () => {

    let sut: Run

    let owner: object

    beforeEach(() => {
      owner = {}

      const run: Run = async function (this: object, input: string) {
        calls(this, input)

        return input
      }

      sut = Method.Throttle({
        limit: 1,
        per_ms: PER_MS,
        timeout_ms: TIMEOUT_MS,
      })(run, contextOf('run', run))
    })

    it('should start a call over the limit when the window frees', async () => {
      // Given: the window is full
      fire(sut.call(owner, 'a'))

      // When:
      const result = sut.call(owner, value)

      await vi.advanceTimersByTimeAsync(PER_MS)

      // Then:
      await expect(result).resolves.toBe(value)
      expect(calls).toHaveBeenLastCalledWith(owner, value)
    })

  })

})
