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
import { TelemetryIds, TsFoundation } from '../../lifecycle'

import {
  idsOf,
  RecordingTelemetry,
  recordingTelemetry,
} from './telemetry'

const AMOUNT = 2
const PER_MS = 1_000

describe('Method.Bulk with a telemetry hook', () => {

  let body: Mock
  let recording: RecordingTelemetry
  let eventIds: (TelemetryIds | undefined)[]
  let entry: string
  let error: Error

  class Target {

    @Method.Bulk<string>({
      amount: AMOUNT,
      per_ms: PER_MS,
    })
    async send (entries: string[]): Promise<void> {
      await body(entries, recording.telemetry.ids())
    }

  }

  const queueInSpan = (sut: Target): Promise<void> => Fn.Trace()(async function handle (): Promise<void> {
    await Promise.resolve()

    void sut
      .send([entry])
      .catch(() => undefined)
  })()

  beforeEach(() => {
    vi.useFakeTimers()
    body = vi.fn()
    recording = recordingTelemetry()
    eventIds = []
    entry = faker.string.uuid()
    error = new Error(faker.lorem.sentence())
    TsFoundation
      .setLogger({ logger: null })
      .setTelemetry({
        telemetry: {
          ...recording.telemetry,
          event: event => {
            eventIds.push(recording.telemetry.ids())
            recording.telemetry.event(event)
          },
        },
      })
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

    describe('when a batch is sent after the call that queued it ended', () => {

      it('should send it in a root span named after the method and end it as ok', async () => {
        // Given:
        const sut = new Target()

        await queueInSpan(sut)

        // When:
        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then:
        expect(recording.spans).toEqual([
          expect.objectContaining({ name: 'handle' }),
          {
            attributes: {},
            function: 'Target.send',
            name: 'bulk Target.send',
            root: true,
            scope: 'global',
          },
        ])
        expect(recording.outcomes).toEqual([{ status: 'ok' }, { status: 'ok' }])
      })

      it('should record bulk.sent and run the method inside the batch\'s span', async () => {
        // Given:
        const sut = new Target()

        await queueInSpan(sut)

        // When:
        await vi.advanceTimersByTimeAsync(PER_MS)

        // Then:
        expect(body).toHaveBeenCalledExactlyOnceWith([entry], idsOf('bulk Target.send'))
        expect(recording.events).toEqual([expect.objectContaining({ name: 'bulk.sent' })])
        expect(eventIds).toEqual([idsOf('bulk Target.send')])
      })

    })

  })

  describe('edge cases', () => {

    describe('when no hook is set', () => {

      it('should send the batch without a span', async () => {
        // Given:
        TsFoundation.setTelemetry({ telemetry: undefined })

        const sut = new Target()

        // When:
        const result = sut.send(faker.helpers.multiple(() => faker.string.uuid(), { count: AMOUNT }))

        await vi.advanceTimersByTimeAsync(0)

        // Then:
        await expect(result).resolves.toBeUndefined()
        expect(body).toHaveBeenCalledExactlyOnceWith(expect.any(Array), undefined)
        expect(recording.spans).toEqual([])
      })

    })

  })

  describe('error paths', () => {

    describe('when the batch fails', () => {

      it('should end its span with the error and reject the callers with it', async () => {
        // Given:
        body.mockRejectedValueOnce(error)

        const sut = new Target()

        // When:
        const result = sut.send(faker.helpers.multiple(() => faker.string.uuid(), { count: AMOUNT }))
        const settled = expect(result).rejects.toBe(error)

        await vi.advanceTimersByTimeAsync(0)

        // Then:
        await settled
        expect(recording.outcomes).toEqual([{
          error,
          status: 'error',
        }])
        expect(recording.events).toEqual([expect.objectContaining({
          error,
          name: 'bulk.sent',
        })])
      })

    })

  })

})
