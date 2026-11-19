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
  Class,
  Fn,
  Method,
} from '..'
import {
  FailureInstance,
  NotFoundFailure,
  OperationCanceledIssue,
  TypeFailure,
} from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { sleep } from '../../utils'

const EVERY_MS = 1_000
const RUN_MS = 300

describe('Method.Interval', () => {

  let body: Mock
  let log: Mock
  let value: string

  const thrown = (e: unknown) => (): never => {
    throw e
  }

  beforeEach(() => {
    vi.useFakeTimers()
    body = vi.fn()
    log = vi.fn()
    value = faker.string.alpha(10)
    body.mockResolvedValue(value)
    TsFoundation.setLogger({ logger: { log } })
  })

  afterEach(async () => {
    const disposed = TsFoundation.dispose()

    await vi.runOnlyPendingTimersAsync()
    await disposed
    TsFoundation.reset()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when a static method is decorated', () => {

      it('should run it every every_ms from the class\'s definition', async () => {
        // Given:
        class Rates {

          @Method.Interval({ every_ms: EVERY_MS })
          static async refresh (): Promise<string> {
            return body(this)
          }

        }

        // When:
        await vi.advanceTimersByTimeAsync(2 * EVERY_MS)

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
        expect(body).toHaveBeenCalledWith(Rates)
      })

    })

    describe('when an instance method is decorated in a class marked Class.AutoStart', () => {

      it('should run it for each instance from its creation', async () => {
        // Given:
        @Class.AutoStart()
        class Rates {

          @Method.Interval({ every_ms: EVERY_MS })
          async refresh (): Promise<string> {
            return body(this)
          }

        }

        const first = new Rates()
        const second = new Rates()

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
        expect(body.mock.calls).toEqual([[first], [second]])
      })

      it('should stop the runs of the instance it disposes', async () => {
        // Given:
        @Class.AutoStart()
        class Rates {

          @Method.Interval({ every_ms: EVERY_MS })
          async refresh (): Promise<string> {
            return body(this)
          }

        }

        const sut = new Rates()
        const other = new Rates()

        // When:
        await TsFoundation.dispose(sut)
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(body).toHaveBeenCalledExactlyOnceWith(other)
      })

    })

    describe('when a function is wrapped', () => {

      it('should run it every every_ms until the wrapper is disposed', async () => {
        // Given:
        const sut = Fn.Interval({ every_ms: EVERY_MS })(async function poll (): Promise<string> {
          return body()
        })

        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // When:
        await TsFoundation.dispose(sut)
        await vi.advanceTimersByTimeAsync(2 * EVERY_MS)

        // Then:
        expect(body).toHaveBeenCalledOnce()
      })

      it('should keep the function callable with its this, and named', async () => {
        // Given:
        const target = { id: faker.string.uuid() }

        // When:
        const sut = Fn.Interval({ every_ms: EVERY_MS })(async function poll (this: unknown): Promise<string> {
          return body(this)
        })

        // Then:
        await expect(Reflect.apply(sut, target, [])).resolves.toBe(value)
        expect(body).toHaveBeenCalledExactlyOnceWith(target)
        expect(sut.name).toBe('poll')
      })

    })

    describe('when a run takes time', () => {

      it('should start the next one every_ms after it settles', async () => {
        // Given:
        body.mockImplementation(() => sleep(RUN_MS))
        Fn.Interval({ every_ms: EVERY_MS })(async (): Promise<void> => body())

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS + RUN_MS + EVERY_MS - 1)

        const before = body.mock.calls.length

        await vi.advanceTimersByTimeAsync(1)

        // Then:
        expect(before).toBe(1)
        expect(body).toHaveBeenCalledTimes(2)
      })

    })

    describe('when a run starts', () => {

      it('should pass a signal not yet aborted', async () => {
        // Given:
        Fn.Interval({ every_ms: EVERY_MS })(async (signal: AbortSignal): Promise<void> => body(signal.aborted))

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(body).toHaveBeenCalledExactlyOnceWith(false)
      })

    })

  })

  describe('edge cases', () => {

    describe('when immediate is true', () => {

      it('should run at once, then every every_ms', async () => {
        // Given:
        Fn.Interval({
          every_ms: EVERY_MS,
          immediate: true,
        })(async (): Promise<void> => body())

        // When:
        await vi.advanceTimersByTimeAsync(0)

        const first = body.mock.calls.length

        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(first).toBe(1)
        expect(body).toHaveBeenCalledTimes(2)
      })

    })

    describe('when disposed before the first run', () => {

      it('should never run', async () => {
        // Given:
        const sut = Fn.Interval({ every_ms: EVERY_MS })(async (): Promise<void> => body())

        // When:
        await TsFoundation.dispose(sut)
        await vi.advanceTimersByTimeAsync(2 * EVERY_MS)

        // Then:
        expect(body).not.toHaveBeenCalled()
      })

    })

    describe('when disposed while a run is in progress', () => {

      it('should abort its signal and resolve once it settles', async () => {
        // Given:
        const settled = vi.fn()

        body.mockImplementation(async (signal: AbortSignal) => {
          await sleep(RUN_MS)
          settled(signal.reason)
        })

        const sut = Fn.Interval({ every_ms: EVERY_MS })(async (signal: AbortSignal): Promise<void> => body(signal))

        await vi.advanceTimersByTimeAsync(EVERY_MS)

        const resolved = vi.fn()

        // When:
        const disposed = TsFoundation.dispose(sut).then(resolved)

        await vi.advanceTimersByTimeAsync(RUN_MS - 1)

        const early = resolved.mock.calls.length

        await vi.advanceTimersByTimeAsync(1)
        await disposed

        // Then:
        expect(early).toBe(0)
        expect(resolved).toHaveBeenCalledOnce()
        expect(settled).toHaveBeenCalledExactlyOnceWith(expect.any(OperationCanceledIssue))
        await vi.advanceTimersByTimeAsync(2 * EVERY_MS)
        expect(body).toHaveBeenCalledOnce()
      })

    })

    describe('when its scope is disposed', () => {

      it('should stop', async () => {
        // Given:
        const scope = TsFoundation.newScope({ name: faker.string.alpha(8) })

        scope.Fn.Interval({ every_ms: EVERY_MS })(async (): Promise<void> => body())

        // When:
        await TsFoundation.dispose(scope)
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(body).not.toHaveBeenCalled()
      })

    })

    describe('when a timer is pending', () => {

      it('should not keep the process alive', () => {
        // Given:
        const schedule = vi.spyOn(globalThis, 'setTimeout')

        // When:
        Fn.Interval({ every_ms: EVERY_MS })(async (): Promise<void> => body())

        // Then:
        expect(schedule.mock.results[0]?.value.hasRef()).toBe(false)
      })

    })

  })

  describe('error paths', () => {

    describe('when a run fails', () => {

      it('should report the error and run again', async () => {
        // Given:
        const error = new Error(faker.lorem.sentence())

        body.mockRejectedValueOnce(error)
        Fn.Interval({ every_ms: EVERY_MS })(async function poll (): Promise<void> {
          await body()
        })

        // When:
        await vi.advanceTimersByTimeAsync(2 * EVERY_MS)

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          cause: error,
          level: 'error',
          method: 'poll',
          name: FailureInstance.name,
          scope: 'global',
          sender: 'unknown',
        }))
      })

      it('should report an issue as thrown, named after the class and method', async () => {
        // Given:
        const issue = new NotFoundFailure()

        body.mockImplementationOnce(thrown(issue))

        class Rates {

          @Method.Interval({ every_ms: EVERY_MS })
          static async refresh (): Promise<void> {
            await body()
          }

        }

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(Rates.name).toBe('Rates')
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          method: 'refresh',
          name: issue.name,
          sender: 'Rates',
        }))
      })

      it('should report nothing for a canceled run', async () => {
        // Given:
        body.mockRejectedValueOnce(new OperationCanceledIssue())
        Fn.Interval({ every_ms: EVERY_MS })(async (): Promise<void> => body())

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(body).toHaveBeenCalledOnce()
        expect(log).not.toHaveBeenCalled()
      })

    })

    describe('when the args are invalid', () => {

      it.each<[string, unknown]>([
        ['no args', undefined],
        ['no every_ms', {}],
        ['a zero every_ms', { every_ms: 0 }],
        ['a negative every_ms', { every_ms: -EVERY_MS }],
        ['a string every_ms', { every_ms: '1000' }],
        ['a NaN every_ms', { every_ms: Number.NaN }],
        ['immediate that is not a boolean', {
          every_ms: EVERY_MS,
          immediate: 'yes',
        }],
        ['a scope that is not a scope', {
          every_ms: EVERY_MS,
          scope: { name: 'billing' },
        }],
      ])('should throw TypeFailure for %s', (_case, args) => {
        expect(() => Reflect.apply(Method.Interval, undefined, [args])).toThrow(TypeFailure)
        expect(() => Reflect.apply(Fn.Interval, undefined, [args])).toThrow(TypeFailure)
      })

    })

  })

})
