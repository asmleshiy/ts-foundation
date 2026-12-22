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
import { StoreFailure, TypeFailure } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryCacheStore, MemoryLockStore } from '../../stores'
import { sleep } from '../../utils'

import { RecordingTelemetry, recordingTelemetry } from './telemetry'

const HOURLY = '0 * * * *'

const DAILY = '0 3 * * *'

const START = '2026-12-01T10:30:00.000Z'

const HOUR_MS = 3_600_000

const SETTLE_MS = 10

describe('Method.Cron with catch_up_ms', () => {

  let body: Mock
  let log: Mock
  let lock: MemoryLockStore
  let cache: MemoryCacheStore
  let recording: RecordingTelemetry
  let shared: string

  /**
   * One process: a wrapper of its own, sharing the stores.
   */
  const processOf = (
    name = 'a',
    { at = HOURLY, catch_up_ms = 6 * HOUR_MS }: { at?: string; catch_up_ms?: number } = {},
    run: () => Promise<void> = async () => body(name),
  ): () => Promise<void> => Fn.Cron({
    at,
    catch_up_ms,
    shared,
    tz: 'UTC',
  })(run)

  const recordOf = async (): Promise<string | undefined> => (await cache.get({
    key: {
      id: 'cron.last',
      name: shared,
    },
  })).value

  const setRecord = async (iso: string): Promise<void> => {
    await cache.set({
      key: {
        id: 'cron.last',
        name: shared,
      },
      value: iso,
    })
  }

  const runEvents = (): unknown[] => recording.events.filter(({ name }) => name === 'cron.run')

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(START))
    body = vi.fn()
    log = vi.fn()
    lock = new MemoryLockStore()
    cache = new MemoryCacheStore()
    recording = recordingTelemetry()
    shared = `report.${ faker.string.alpha(8) }`
    TsFoundation
      .setLogger({ logger: { log } })
      .setStore({
        cache,
        lock,
      })
      .setTelemetry({ telemetry: recording.telemetry })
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

    describe('when no match was ever taken', () => {

      it('should NOT run at once, and record the first match it runs', async () => {
        // Given:
        processOf()

        // When:
        await vi.advanceTimersByTimeAsync(SETTLE_MS)

        // Then:
        expect(body).not.toHaveBeenCalled()

        // When: 11:00
        await vi.advanceTimersByTimeAsync(HOUR_MS / 2)

        // Then:
        expect(body).toHaveBeenCalledOnce()
        await expect(recordOf()).resolves.toBe('2026-12-01T11:00:00.000Z')
      })

    })

    describe('when matches passed within the window since the last one taken', () => {

      it('should run once at once for the latest, recording it as caught up', async () => {
        // Given: the 07:00 run was the last; 08:00, 09:00 and 10:00 passed
        await setRecord('2026-12-01T07:00:00.000Z')

        const acquire = vi.spyOn(lock, 'acquire')

        // When:
        processOf()
        await vi.advanceTimersByTimeAsync(SETTLE_MS)

        // Then:
        expect(body).toHaveBeenCalledOnce()
        expect(acquire).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          key: {
            id: '2026-12-01T10:00:00.000Z',
            name: shared,
          },
        }))
        await expect(recordOf()).resolves.toBe('2026-12-01T10:00:00.000Z')
        expect(runEvents()).toEqual([expect.objectContaining({
          at: HOURLY,
          caught_up: true,
          result: 'ok',
        })])
      })

      it('should then run at the next match as usual', async () => {
        // Given:
        await setRecord('2026-12-01T07:00:00.000Z')
        processOf()

        // When: 11:00
        await vi.advanceTimersByTimeAsync(HOUR_MS / 2)

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
        expect(runEvents()[1]).not.toHaveProperty('caught_up')
      })

    })

    describe('when the window is longer than the gap between matches', () => {

      it('should run once, not once per missed match', async () => {
        // Given: two days down
        await setRecord('2026-11-29T10:00:00.000Z')

        // When:
        processOf('a', { catch_up_ms: 7 * 24 * HOUR_MS })
        await vi.advanceTimersByTimeAsync(SETTLE_MS)

        // Then:
        expect(body).toHaveBeenCalledOnce()
      })

    })

    describe('when two processes start together', () => {

      it('should catch up once across them', async () => {
        // Given:
        await setRecord('2026-12-01T07:00:00.000Z')

        // When:
        processOf('a')
        processOf('b')
        await vi.advanceTimersByTimeAsync(SETTLE_MS)

        // Then:
        expect(body).toHaveBeenCalledOnce()
      })

    })

    describe('when a run outlasts the next matches', () => {

      it('should catch up the latest one it passed once it settles', async () => {
        // Given: the 11:00 run lasts until 13:30
        processOf('a', {}, async () => {
          body('a')

          if (body.mock.calls.length === 1) await sleep(2.5 * HOUR_MS)
        })

        // When: 13:30 and a moment
        const threeHours = 3 * HOUR_MS

        await vi.advanceTimersByTimeAsync(threeHours + SETTLE_MS)

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
        expect(runEvents()).toEqual([
          expect.objectContaining({ result: 'ok' }),
          expect.objectContaining({
            caught_up: true,
            result: 'ok',
          }),
        ])
        await expect(recordOf()).resolves.toBe('2026-12-01T13:00:00.000Z')
      })

    })

    describe('when a run fails', () => {

      it('should count its match as taken: a restart does not catch it up', async () => {
        // Given: the 11:00 run fails
        const stop = processOf('a', {}, async () => {
          body('a')
          throw new Error('down')
        })

        await vi.advanceTimersByTimeAsync(HOUR_MS / 2)
        await TsFoundation.dispose(stop)

        // When: a process starts at 11:30
        await vi.advanceTimersByTimeAsync(HOUR_MS / 2)
        processOf('b')
        await vi.advanceTimersByTimeAsync(SETTLE_MS)

        // Then:
        expect(body.mock.calls).toEqual([['a']])
      })

    })

  })

  describe('edge cases', () => {

    describe('when the missed matches are older than the window', () => {

      beforeEach(async () => {
        // Given: the daily 03:00 run of yesterday was the last; today's 03:00 is 7.5 hours old
        await setRecord('2026-11-30T03:00:00.000Z')
      })

      it('should NOT run, and record the gap as missed', async () => {
        // When:
        processOf('a', { at: DAILY })
        await vi.advanceTimersByTimeAsync(SETTLE_MS)

        // Then:
        expect(body).not.toHaveBeenCalled()
        expect(runEvents()).toEqual([expect.objectContaining({
          at: DAILY,
          result: 'missed',
        })])
      })

      it('should record the gap once across processes', async () => {
        // When:
        processOf('a', { at: DAILY })
        processOf('b', { at: DAILY })
        await vi.advanceTimersByTimeAsync(SETTLE_MS)

        // Then:
        expect(runEvents()).toHaveLength(1)
      })

      it('should move the record past the window, so a later start does not record it again', async () => {
        // Given:
        const first = processOf('a', { at: DAILY })

        await vi.advanceTimersByTimeAsync(SETTLE_MS)
        await TsFoundation.dispose(first)
        await vi.advanceTimersByTimeAsync(2 * 60_000)

        // When:
        processOf('b', { at: DAILY })
        await vi.advanceTimersByTimeAsync(SETTLE_MS)

        // Then:
        expect(runEvents()).toHaveLength(1)
      })

      it('should run at the next match as usual', async () => {
        // Given:
        processOf('a', { at: DAILY })

        // When: tomorrow 03:00
        await vi.advanceTimersByTimeAsync(17 * HOUR_MS)

        // Then:
        expect(body).toHaveBeenCalledOnce()
      })

    })

  })

  describe('error paths', () => {

    describe('when no cache store is set', () => {

      it('should report TypeFailure once and run as without catch_up_ms', async () => {
        // Given:
        TsFoundation.setStore({ cache: undefined })

        // When: 12:00
        processOf()
        await vi.advanceTimersByTimeAsync(1.5 * HOUR_MS)

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: TypeFailure.name }))
      })

    })

    describe('when reading the record fails', () => {

      it('should report StoreFailure once and run as without catch_up_ms', async () => {
        // Given:
        await setRecord('2026-12-01T07:00:00.000Z')
        vi.spyOn(cache, 'get').mockRejectedValue(new Error('down'))

        // When: 12:00
        processOf()
        await vi.advanceTimersByTimeAsync(1.5 * HOUR_MS)

        // Then:
        expect(body).toHaveBeenCalledTimes(2)
        expect(runEvents()).not.toContainEqual(expect.objectContaining({ caught_up: true }))
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: StoreFailure.name }))
      })

    })

    describe('when writing the record fails', () => {

      it('should report StoreFailure and run all the same', async () => {
        // Given:
        vi.spyOn(cache, 'set').mockRejectedValue(new Error('down'))

        // When: 11:00
        processOf()
        await vi.advanceTimersByTimeAsync(HOUR_MS / 2)

        // Then:
        expect(body).toHaveBeenCalledOnce()
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: StoreFailure.name }))
      })

    })

    describe('when the args are invalid', () => {

      it.each<[string, unknown]>([
        ['catch_up_ms without shared', {
          at: HOURLY,
          catch_up_ms: HOUR_MS,
        }],
        ['a zero catch_up_ms', {
          at: HOURLY,
          catch_up_ms: 0,
          shared: 'x',
        }],
        ['an infinite catch_up_ms', {
          at: HOURLY,
          catch_up_ms: Infinity,
          shared: 'x',
        }],
      ])('should throw TypeFailure for %s', (_case, args) => {
        expect(() => Reflect.apply(Fn.Cron, undefined, [args])).toThrow(TypeFailure)
      })

    })

  })

})
