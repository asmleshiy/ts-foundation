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
import { IssueCode, OperationCanceledIssue, RuntimeFailure } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryLockStore } from '../../stores'

import {
  idsOf,
  RecordingTelemetry,
  recordingTelemetry,
} from './telemetry'

const EVERY_MS = 1_000

describe('Method.Interval with a telemetry hook', () => {

  let body: Mock
  let log: Mock
  let recording: RecordingTelemetry
  let error: Error

  const poll = (): () => Promise<void> => Fn.Interval({ every_ms: EVERY_MS })(async function poll (): Promise<void> {
    await body(recording.telemetry.ids())
  })

  beforeEach(() => {
    vi.useFakeTimers()
    body = vi.fn()
    log = vi.fn()
    recording = recordingTelemetry()
    error = new Error(faker.lorem.sentence())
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
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when a run succeeds', () => {

      it('should run it in a root span named after the method and end it as ok', async () => {
        // Given:
        poll()

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(recording.spans).toEqual([{
          attributes: {},
          function: 'poll',
          name: 'interval poll',
          root: true,
          scope: 'global',
        }])
        expect(recording.outcomes).toEqual([{ status: 'ok' }])
        expect(body).toHaveBeenCalledExactlyOnceWith(idsOf('interval poll'))
      })

      it('should record an ok run', async () => {
        // Given:
        poll()

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(recording.events).toEqual([{
          decorator: 'Method.Interval',
          function: 'poll',
          name: 'interval.run',
          result: 'ok',
          scope: 'global',
        }])
      })

    })

    describe('when a method of a class runs', () => {

      it('should name the span after the class and method', async () => {
        // Given:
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
        expect(recording.spans).toEqual([expect.objectContaining({
          function: 'Rates.refresh',
          name: 'interval Rates.refresh',
        })])
      })

    })

  })

  describe('edge cases', () => {

    describe('when another process holds the shared lock', () => {

      it('should record a skipped run', async () => {
        // Given:
        const shared = `sweep.${ faker.string.alpha(8) }`
        const lock = new MemoryLockStore()

        await lock.acquire({
          key: { name: shared },
          ttl_ms: 10 * EVERY_MS,
        })
        TsFoundation.setStore({ lock })
        Fn.Interval({
          every_ms: EVERY_MS,
          shared,
        })(async (): Promise<void> => body())

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(body).not.toHaveBeenCalled()
        expect(recording.events).toEqual([expect.objectContaining({ result: 'skipped' })])
        expect(recording.outcomes).toEqual([{ status: 'ok' }])
      })

    })

    describe('when the run is canceled', () => {

      it('should end the span as canceled and record no run', async () => {
        // Given:
        const issue = new OperationCanceledIssue()

        body.mockRejectedValueOnce(issue)
        poll()

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(recording.outcomes).toEqual([{
          error: issue,
          status: 'canceled',
        }])
        expect(recording.events).toEqual([])
      })

    })

    describe('when no hook is set', () => {

      it('should run without a span', async () => {
        // Given:
        TsFoundation.setTelemetry({ telemetry: undefined })
        poll()

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(body).toHaveBeenCalledExactlyOnceWith(undefined)
        expect(recording.spans).toEqual([])
      })

    })

  })

  describe('error paths', () => {

    describe('when a run fails', () => {

      it('should end the span with the error, record it and report it, counted as issue.reported', async () => {
        // Given:
        body.mockRejectedValueOnce(error)
        poll()

        // When:
        await vi.advanceTimersByTimeAsync(EVERY_MS)

        // Then:
        expect(recording.outcomes).toEqual([{
          error,
          status: 'error',
        }])
        expect(recording.events).toEqual([
          expect.objectContaining({ result: 'error' }),
          {
            code: IssueCode.Runtime,
            decorator: 'Method.Interval',
            error: RuntimeFailure.name,
            function: 'poll',
            level: 'error',
            name: 'issue.reported',
            scope: 'global',
          },
        ])
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ cause: error }))
      })

    })

  })

})
