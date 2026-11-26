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
import { OperationCanceledIssue, OperationThrottledIssue, TypeFailure } from '../../exceptions'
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
        by: (group: string) => group,
        limit: 1,
        per_ms: PER_MS,
        timeout_ms: TIMEOUT_MS,
      })
      async grouped (group: string, input: string): Promise<string> {
        calls(group, input)

        return input
      }

      @Method.Throttle({
        by: (group: string) => group,
        limit: 1,
        per_ms: PER_MS,
        timeout_ms: 0,
      })
      async groupedNoWait (group: string, input: string): Promise<string> {
        calls(group, input)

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

    it('should queue a call after calls that started at once filled the window', async () => {
      // Given: two calls started at once
      const target = new Target()

      await target.rate('a')
      await target.rate('b')

      // When:
      const sut = target.rate(value)

      await flush()

      // Then: queued until a ages out
      expect(calls).not.toHaveBeenCalledWith(value)

      await vi.advanceTimersByTimeAsync(PER_MS)
      await expect(sut).resolves.toBe(value)
    })

    it('should start a queued call before a later one once the window frees', async () => {
      // Given: a call queued behind a full window
      const target = new Target()

      fire(target.rate('a'))
      fire(target.rate('b'))
      fire(target.rate('c'))

      // When: the window frees for one start
      await vi.advanceTimersByTimeAsync(PER_MS)
      fire(target.rate('d'))
      await flush()

      // Then: c started before d
      expect(calls.mock.calls.map(([input]) => input)).toEqual(['a', 'b', 'c', 'd'])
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

  describe('when by is given', () => {

    it('should keep a window per group', async () => {
      // Given: the window of group a is full
      const target = new Target()

      fire(target.grouped('a', 'first'))

      // When:
      const sut = target.grouped('b', value)

      await flush()

      // Then:
      await expect(sut).resolves.toBe(value)
    })

    it('should queue a call over the limit of its group', async () => {
      // Given: the window of group a is full
      const target = new Target()

      fire(target.grouped('a', 'first'))

      // When:
      const sut = target.grouped('a', value)

      await vi.advanceTimersByTimeAsync(PER_MS - 1)

      // Then: still queued
      expect(calls).not.toHaveBeenCalledWith('a', value)

      await vi.advanceTimersByTimeAsync(1)
      await expect(sut).resolves.toBe(value)
    })

    it('should start the queued calls of a group in call order', async () => {
      // Given: the window of group a is full
      const target = new Target()

      fire(target.grouped('a', 'first'))

      // When:
      fire(target.grouped('a', 'second'))
      fire(target.grouped('a', 'third'))
      await vi.advanceTimersByTimeAsync(PER_MS * 2)

      // Then:
      expect(calls.mock.calls).toEqual([['a', 'first'], ['a', 'second'], ['a', 'third']])
    })

    it('should share the window of a group across instances', async () => {
      // Given: the window of group a is full on another instance
      fire(new Target().grouped('a', 'first'))

      // When:
      fire(new Target().grouped('a', value))
      await flush()

      // Then:
      expect(calls).not.toHaveBeenCalledWith('a', value)
    })

    it('should reject at once with timeout_ms: 0 only in the full group', async () => {
      // Given: the window of group a is full
      const target = new Target()

      await target.groupedNoWait('a', 'first')

      // When:
      const full = target.groupedNoWait('a', value)
      const free = target.groupedNoWait('b', value)

      // Then:
      await expect(full).rejects.toBeInstanceOf(OperationThrottledIssue)
      await expect(free).resolves.toBe(value)
    })

    it('should leave no timer behind once a group is idle', async () => {
      // Given: a call in group a
      await new Target().grouped('a', value)

      // When:
      await vi.advanceTimersByTimeAsync(PER_MS)

      // Then:
      expect(vi.getTimerCount()).toBe(0)
    })

    it('should throw TypeFailure when by returns no string', async () => {
      // Given:
      class Numbered {

        @Method.Throttle({ by: (id: number) => id as unknown as string })
        async run (id: number): Promise<number> {
          calls(id)

          return id
        }

      }

      // When:
      const sut = new Numbered().run(faker.number.int())

      // Then:
      await expect(sut).rejects.toBeInstanceOf(TypeFailure)
      expect(calls).not.toHaveBeenCalled()
    })

    it('should reject with the error by throws', async () => {
      // Given:
      const error = new Error(faker.lorem.word())

      class Failing {

        @Method.Throttle({
          by: (): string => {
            throw error
          },
        })
        async run (): Promise<void> {
          calls()
        }

      }

      // When:
      const sut = new Failing().run()

      // Then:
      await expect(sut).rejects.toBe(error)
      expect(calls).not.toHaveBeenCalled()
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

    it('should cancel queued calls and let the running ones finish', async () => {
      // Given: two calls running, one queued
      const target = new Target()
      const running = Promise.all([target.slow('a'), target.slow('b')])
      const queued = target.slow(value)
      const canceled = expect(queued).rejects.toBeInstanceOf(OperationCanceledIssue)

      await flush()

      // When:
      await TsFoundation.dispose()

      // Then:
      await canceled
      release()
      await expect(running).resolves.toEqual(['a', 'b'])
      expect(calls).not.toHaveBeenCalledWith(value)
    })

    it('should cancel the queued calls of every group', async () => {
      // Given: a call queued in groups a and b
      const target = new Target()

      fire(target.grouped('a', 'first'))
      fire(target.grouped('b', 'first'))

      const canceled = Promise.all([
        expect(target.grouped('a', value)).rejects.toBeInstanceOf(OperationCanceledIssue),
        expect(target.grouped('b', value)).rejects.toBeInstanceOf(OperationCanceledIssue),
      ])

      await flush()

      // When:
      await TsFoundation.dispose()

      // Then:
      await canceled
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
