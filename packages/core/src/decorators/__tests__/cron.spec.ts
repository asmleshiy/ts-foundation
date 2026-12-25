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
  CronArgs,
  Fn,
  Method,
} from '..'
import {
  OperationCanceledIssue,
  RuntimeFailure,
  TypeFailure,
} from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryLockStore } from '../../stores'
import { sleep } from '../../utils'

import { RecordingTelemetry, recordingTelemetry } from './telemetry'

const EVERY_FIVE_MINUTES = '*/5 * * * *'

const START = '2026-12-01T10:00:30.000Z'

/**
 * From `START` to the first match of `EVERY_FIVE_MINUTES`, 10:05.
 */
const FIRST_MS = 270_000

const PERIOD_MS = 300_000

const TWO_PERIODS_MS = 600_000

const SECOND_MS = 1_000

describe('Method.Cron', () => {

  let body: Mock
  let log: Mock

  const poll = (args: Partial<CronArgs> = {}): () => Promise<void> => Fn.Cron({
    at: EVERY_FIVE_MINUTES,
    tz: 'UTC',
    ...args,
  } as CronArgs)(async function poll (signal?: AbortSignal): Promise<void> {
    await body(signal)
  })

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(START))
    body = vi.fn()
    log = vi.fn()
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

      it('should run it at each match from the class\'s definition', async () => {
        // Given:
        class Reports {

          @Method.Cron({
            at: EVERY_FIVE_MINUTES,
            tz: 'UTC',
          })
          static async daily (): Promise<void> {
            await body(this)
          }

        }

        // When:
        await vi.advanceTimersByTimeAsync(FIRST_MS + PERIOD_MS)

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
        expect(body).toHaveBeenCalledWith(Reports)
      })

    })

    describe('when an instance method is decorated in a class marked Class.Active', () => {

      it('should run it for each instance until the instance is disposed', async () => {
        // Given:
        @Class.Active()
        class Reports {

          @Method.Cron({
            at: EVERY_FIVE_MINUTES,
            tz: 'UTC',
          })
          async daily (): Promise<void> {
            await body(this)
          }

        }

        const sut = new Reports()
        const other = new Reports()

        // When:
        await TsFoundation.dispose(sut)
        await vi.advanceTimersByTimeAsync(FIRST_MS)

        // Then:
        expect(body).toHaveBeenCalledExactlyOnceWith(other)
      })

    })

    describe('when a function is wrapped', () => {

      it('should run it at each match until the wrapper is disposed', async () => {
        // Given:
        const sut = poll()

        await vi.advanceTimersByTimeAsync(FIRST_MS)

        // When:
        await TsFoundation.dispose(sut)
        await vi.advanceTimersByTimeAsync(2 * PERIOD_MS)

        // Then:
        expect(body).toHaveBeenCalledOnce()
      })

      it('should not run before the first match', async () => {
        // Given:
        poll()

        // When:
        await vi.advanceTimersByTimeAsync(FIRST_MS - 1)

        // Then:
        expect(body).not.toHaveBeenCalled()
      })

      it('should pass a signal not yet aborted', async () => {
        // Given:
        Fn.Cron({
          at: EVERY_FIVE_MINUTES,
          tz: 'UTC',
        })(async (signal: AbortSignal): Promise<void> => body(signal.aborted))

        // When:
        await vi.advanceTimersByTimeAsync(FIRST_MS)

        // Then:
        expect(body).toHaveBeenCalledExactlyOnceWith(false)
      })

      it('should stay callable directly', async () => {
        // Given:
        const sut = poll()

        // When:
        await sut()

        // Then:
        expect(body).toHaveBeenCalledExactlyOnceWith(undefined)
      })

    })

    describe('when a time zone is given', () => {

      it('should run at the wall-clock time there', async () => {
        // Given: 12:00 in Kyiv is 10:00Z in December
        vi.setSystemTime(new Date('2026-12-01T09:59:00.000Z'))
        poll({
          at: '0 12 * * *',
          tz: 'Europe/Kyiv',
        })

        // When:
        await vi.advanceTimersByTimeAsync(59 * SECOND_MS)

        const early = body.mock.calls.length

        await vi.advanceTimersByTimeAsync(SECOND_MS)

        // Then:
        expect(early).toBe(0)
        expect(body).toHaveBeenCalledOnce()
      })

    })

  })

  describe('edge cases', () => {

    describe('when a run outlasts the next match', () => {

      it('should skip the matches it passed', async () => {
        // Given: the 10:05 run lasts until 10:12, so 10:10 is skipped
        const times: string[] = []

        body.mockImplementation(async () => {
          times.push(new Date().toISOString())
          await sleep(7 * 60_000)
        })
        poll()

        // When:
        await vi.advanceTimersByTimeAsync(FIRST_MS + TWO_PERIODS_MS)

        // Then:
        expect(times).toEqual(['2026-12-01T10:05:00.000Z', '2026-12-01T10:15:00.000Z'])
      })

    })

    describe('when the next match is further than a timer keeps', () => {

      it('should wait in chained timers and run once at the match', async () => {
        // Given: 1 January 00:00 is 31 days away, past setTimeout's 24.8 days
        poll({ at: '0 0 1 1 *' })

        const untilMatch = Date.parse('2027-01-01T00:00:00.000Z') - Date.parse(START)

        // When:
        await vi.advanceTimersByTimeAsync(untilMatch - SECOND_MS)

        const early = body.mock.calls.length

        await vi.advanceTimersByTimeAsync(SECOND_MS)

        // Then:
        expect(early).toBe(0)
        expect(body).toHaveBeenCalledOnce()
      })

    })

    describe('when disposed while a run is in progress', () => {

      it('should abort its signal and resolve once it settles', async () => {
        // Given:
        const settled = vi.fn()

        body.mockImplementation(async (signal: AbortSignal) => {
          await sleep(SECOND_MS)
          settled(signal.reason)
        })

        const sut = poll()

        await vi.advanceTimersByTimeAsync(FIRST_MS)

        // When:
        const disposed = TsFoundation.dispose(sut)

        await vi.advanceTimersByTimeAsync(SECOND_MS)
        await disposed

        // Then:
        expect(settled).toHaveBeenCalledExactlyOnceWith(expect.any(OperationCanceledIssue))
      })

    })

    describe('when a timer is pending', () => {

      it('should not keep the process alive', () => {
        // Given:
        const schedule = vi.spyOn(globalThis, 'setTimeout')

        // When:
        poll()

        // Then:
        expect(schedule.mock.results[0]?.value.hasRef()).toBe(false)
      })

    })

  })

  describe('error paths', () => {

    describe('when a run fails', () => {

      it('should report the error and run at the next match', async () => {
        // Given:
        const error = new Error(faker.lorem.sentence())

        body.mockRejectedValueOnce(error)
        poll()

        // When:
        await vi.advanceTimersByTimeAsync(FIRST_MS + PERIOD_MS)

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          cause: error,
          level: 'error',
          method: 'poll',
          name: RuntimeFailure.name,
        }))
      })

    })

    describe('when the args are invalid', () => {

      it.each<[string, unknown]>([
        ['no args', undefined],
        ['no at', { tz: 'UTC' }],
        ['an invalid at', { at: '61 * * * *' }],
        ['an at no date matches', { at: '0 0 30 2 *' }],
        ['an unknown tz', {
          at: EVERY_FIVE_MINUTES,
          tz: 'Mars/Olympus',
        }],
        ['an empty shared key', {
          at: EVERY_FIVE_MINUTES,
          shared: '',
        }],
        ['a scope that is not a scope', {
          at: EVERY_FIVE_MINUTES,
          scope: { name: 'billing' },
        }],
      ])('should throw TypeFailure for %s', (_case, args) => {
        expect(() => Reflect.apply(Method.Cron, undefined, [args])).toThrow(TypeFailure)
        expect(() => Reflect.apply(Fn.Cron, undefined, [args])).toThrow(TypeFailure)
      })

    })

  })

  describe('with shared', () => {

    let lock: MemoryLockStore
    let shared: string

    /**
     * One process: a wrapper of its own, sharing only the lock store.
     */
    const processOf = (name: string, run: () => Promise<void> = async () => body(name)): () => Promise<void> =>
      Fn.Cron({
        at: EVERY_FIVE_MINUTES,
        shared,
        tz: 'UTC',
      })(run)

    beforeEach(() => {
      lock = new MemoryLockStore()
      shared = `report.${ faker.string.alpha(8) }`
      TsFoundation.setStore({ lock })
    })

    it('should run each match once across processes', async () => {
      // Given:
      processOf('a')
      processOf('b')

      // When:
      await vi.advanceTimersByTimeAsync(FIRST_MS + TWO_PERIODS_MS)

      // Then:
      expect(body).toHaveBeenCalledTimes(3)
    })

    it('should lock the match for a minute', async () => {
      // Given:
      const acquire = vi.spyOn(lock, 'acquire')

      processOf('a')

      // When:
      await vi.advanceTimersByTimeAsync(FIRST_MS)

      // Then:
      expect(acquire).toHaveBeenCalledExactlyOnceWith({
        key: {
          id: '2026-12-01T10:05:00.000Z',
          name: shared,
        },
        ttl_ms: 60_000,
      })
    })

    it('should let another process run the next match while a long run goes on', async () => {
      // Given: a's 10:05 run lasts until 10:12
      processOf('a', async () => {
        body('a')
        await sleep(7 * 60_000)
      })
      processOf('b')

      // When:
      await vi.advanceTimersByTimeAsync(FIRST_MS + PERIOD_MS)

      // Then:
      expect(body.mock.calls).toEqual([['a'], ['b']])
    })

    it('should skip the run and report TypeFailure without a lock store', async () => {
      // Given:
      TsFoundation.setStore({ lock: undefined })
      processOf('a')

      // When:
      await vi.advanceTimersByTimeAsync(FIRST_MS)

      // Then:
      expect(body).not.toHaveBeenCalled()
      expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: TypeFailure.name }))
    })

  })

  describe('with a telemetry hook', () => {

    let recording: RecordingTelemetry

    beforeEach(() => {
      recording = recordingTelemetry()
      TsFoundation.setTelemetry({ telemetry: recording.telemetry })
    })

    it('should run in a root span named after the function', async () => {
      // Given:
      poll()

      // When:
      await vi.advanceTimersByTimeAsync(FIRST_MS)

      // Then:
      expect(recording.spans).toEqual([{
        attributes: {},
        function: 'poll',
        name: 'cron poll',
        root: true,
        scope: 'global',
      }])
    })

    it('should record an ok run', async () => {
      // Given:
      poll()

      // When:
      await vi.advanceTimersByTimeAsync(FIRST_MS)

      // Then:
      expect(recording.events).toEqual([{
        at: EVERY_FIVE_MINUTES,
        decorator: 'Method.Cron',
        function: 'poll',
        name: 'cron.run',
        result: 'ok',
        scope: 'global',
      }])
    })

    it('should record a skipped run when another process holds the match', async () => {
      // Given:
      const shared = `report.${ faker.string.alpha(8) }`
      const lock = new MemoryLockStore()

      await lock.acquire({
        key: {
          id: '2026-12-01T10:05:00.000Z',
          name: shared,
        },
        ttl_ms: 2 * PERIOD_MS,
      })
      TsFoundation.setStore({ lock })
      poll({ shared })

      // When:
      await vi.advanceTimersByTimeAsync(FIRST_MS)

      // Then:
      expect(body).not.toHaveBeenCalled()
      expect(recording.events).toEqual([expect.objectContaining({ result: 'skipped' })])
    })

  })

})
