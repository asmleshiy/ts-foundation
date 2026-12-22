import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import { CronArgs, Fn } from '..'
import { TypeFailure } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { sleep } from '../../utils'

import { RecordingTelemetry, recordingTelemetry } from './telemetry'

const START = '2026-12-01T10:00:30.000Z'

const MINUTE_MS = 60_000

const HOUR_MS = 3_600_000

describe('Method.Cron with a list or a function as at', () => {

  let body: Mock
  let log: Mock
  let recording: RecordingTelemetry

  const cronOf = (at: CronArgs['at'], tz = 'UTC'): () => Promise<void> => Fn.Cron({
    at,
    tz,
  })(async function report (): Promise<void> {
    body(new Date().toISOString())
  })

  const ranAt = (): unknown[] => body.mock.calls.map(call => call[0] as unknown)

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(START))
    body = vi.fn()
    log = vi.fn()
    recording = recordingTelemetry()
    TsFoundation
      .setLogger({ logger: { log } })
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

    describe('when at is a list', () => {

      it('should run at the earliest match of any, in one timeline', async () => {
        // Given:
        cronOf(['15 * * * *', '45 * * * *'])

        // When: 11:00:30
        await vi.advanceTimersByTimeAsync(HOUR_MS)

        // Then:
        expect(ranAt()).toEqual(['2026-12-01T10:15:00.000Z', '2026-12-01T10:45:00.000Z'])
      })

      it('should run a moment two expressions share once', async () => {
        // Given:
        cronOf(['*/30 * * * *', '0 * * * *'])

        // When: 11:00:30
        await vi.advanceTimersByTimeAsync(HOUR_MS)

        // Then:
        expect(ranAt()).toEqual(['2026-12-01T10:30:00.000Z', '2026-12-01T11:00:00.000Z'])
      })

      it('should record the expression that matched', async () => {
        // Given:
        cronOf(['15 * * * *', '45 * * * *'])

        // When:
        await vi.advanceTimersByTimeAsync(HOUR_MS)

        // Then:
        expect(recording.events.map(event => 'at' in event && event.at)).toEqual(['15 * * * *', '45 * * * *'])
      })

      it('should NOT overlap runs of different expressions', async () => {
        // Given: the 10:15 run lasts until 10:50
        Fn.Cron({
          at: ['15 * * * *', '45 * * * *'],
          tz: 'UTC',
        })(async (): Promise<void> => {
          body(new Date().toISOString())

          if (body.mock.calls.length === 1) await sleep(35 * MINUTE_MS)
        })

        // When: 11:20
        await vi.advanceTimersByTimeAsync(80 * MINUTE_MS)

        // Then: 10:45 passed during the run
        expect(ranAt()).toEqual(['2026-12-01T10:15:00.000Z', '2026-12-01T11:15:00.000Z'])
      })

    })

    describe('when at is a function', () => {

      it('should read it once the code defining the method has run, not when it is decorated', async () => {
        // Given:
        let at = ''
        const read = vi.fn(() => at)

        cronOf(read)
        expect(read).not.toHaveBeenCalled()
        at = '15 * * * *'

        // When:
        await vi.advanceTimersByTimeAsync(15 * MINUTE_MS)

        // Then:
        expect(ranAt()).toEqual(['2026-12-01T10:15:00.000Z'])
        expect(log).not.toHaveBeenCalled()
      })

      it('should follow a change within a minute', async () => {
        // Given:
        let at = '0 * * * *'

        cronOf(() => at)

        // When: changed at 10:05 to every ten minutes
        await vi.advanceTimersByTimeAsync(5 * MINUTE_MS)
        at = '*/10 * * * *'
        await vi.advanceTimersByTimeAsync(6 * MINUTE_MS)

        // Then:
        expect(ranAt()).toEqual(['2026-12-01T10:10:00.000Z'])
      })

      it('should read the time zone it returns with the expressions', async () => {
        // Given: 12:15 in Kyiv is 10:15 UTC
        cronOf(() => ({
          at: '15 12 * * *',
          tz: 'Europe/Kyiv',
        }))

        // When:
        await vi.advanceTimersByTimeAsync(15 * MINUTE_MS)

        // Then:
        expect(ranAt()).toEqual(['2026-12-01T10:15:00.000Z'])
      })

      it('should pause on an empty list and resume once it returns expressions', async () => {
        // Given:
        let at: string[] = []

        cronOf(() => at)

        // When: paused for an hour, then every 30 minutes
        await vi.advanceTimersByTimeAsync(HOUR_MS)
        at = ['*/30 * * * *']
        await vi.advanceTimersByTimeAsync(HOUR_MS)

        // Then:
        expect(ranAt()).toEqual(['2026-12-01T11:30:00.000Z', '2026-12-01T12:00:00.000Z'])
      })

    })

  })

  describe('error paths', () => {

    describe('when a function returns an invalid value', () => {

      it('should report TypeFailure once and keep the last valid schedule', async () => {
        // Given:
        let at = '*/30 * * * *'

        cronOf(() => at)
        await vi.advanceTimersByTimeAsync(MINUTE_MS)

        // When:
        at = 'every day'
        await vi.advanceTimersByTimeAsync(HOUR_MS)

        // Then:
        expect(ranAt()).toEqual(['2026-12-01T10:30:00.000Z', '2026-12-01T11:00:00.000Z'])
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: TypeFailure.name }))
      })

      it('should wait for a valid one when none came before', async () => {
        // Given:
        let at = 'every day'

        cronOf(() => at)
        await vi.advanceTimersByTimeAsync(5 * MINUTE_MS)

        // When:
        at = '*/30 * * * *'
        await vi.advanceTimersByTimeAsync(30 * MINUTE_MS)

        // Then:
        expect(ranAt()).toEqual(['2026-12-01T10:30:00.000Z'])
        expect(log).toHaveBeenCalledOnce()
      })

      it('should report a function that throws', async () => {
        // Given:
        cronOf(() => {
          throw new Error('no config')
        })

        // When:
        await vi.advanceTimersByTimeAsync(MINUTE_MS)

        // Then:
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          message: 'Method.Cron read an invalid at: no config',
          name: TypeFailure.name,
        }))
      })

    })

    describe('when a literal at is invalid', () => {

      it.each<[string, unknown]>([
        ['an empty list', []],
        ['a list with an invalid expression', ['0 * * * *', '61 * * * *']],
        ['a number', 5],
      ])('should throw TypeFailure for %s', (_case, at) => {
        expect(() => Reflect.apply(Fn.Cron, undefined, [{ at }])).toThrow(TypeFailure)
      })

      it('should drop a duplicate expression', async () => {
        // Given:
        cronOf(['0 * * * *', '0 * * * *'])

        // When:
        await vi.advanceTimersByTimeAsync(HOUR_MS)

        // Then:
        expect(body).toHaveBeenCalledOnce()
      })

    })

  })

})
