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
import { OperationCanceledIssue } from '../../exceptions'
import { Telemetry, TsFoundation } from '../../lifecycle'

import {
  idsOf,
  RecordingTelemetry,
  recordingTelemetry,
} from './telemetry'

describe('Method.TryCatch with a telemetry hook', () => {

  let body: Mock
  let log: Mock
  let recording: RecordingTelemetry
  let id: string
  let error: Error

  class Target {

    @Method.TryCatch({ logging: true })
    async fetch (key: string): Promise<string> {
      return body(key)
    }

    @Method.Trace()
    @Method.TryCatch({ logging: true })
    async traced (key: string): Promise<string> {
      return body(key)
    }

    @Method.TryCatch()
    async outer (key: string): Promise<string> {
      return this.fetch(key)
    }

  }

  const failing = (part: Partial<Telemetry>): Telemetry => ({
    event: () => undefined,
    ids: () => undefined,
    inject: () => undefined,
    span: (_args, run) => run({ end: () => undefined }),
    ...part,
  })

  const thrown = (e: unknown) => (): never => {
    throw e
  }

  beforeEach(() => {
    body = vi.fn()
    log = vi.fn()
    recording = recordingTelemetry()
    id = faker.string.uuid()
    error = new Error(faker.lorem.sentence())
    body.mockRejectedValue(error)
    TsFoundation
      .setLogger({ logger: { log } })
      .setTelemetry({ telemetry: recording.telemetry })
  })

  afterEach(() => {
    TsFoundation.reset()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when an error is caught', () => {

      it('should record the issue as an exception event', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = sut.fetch(id)

        // Then:
        await expect(result).rejects.toMatchObject({ cause: error })
        expect(recording.events).toEqual([{
          decorator: 'Method.TryCatch',
          error: expect.objectContaining({ cause: error }),
          function: 'Target.fetch',
          name: 'exception',
          scope: 'global',
        }])
      })

      it('should record it once across nested TryCatch decorators', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = sut.outer(id)

        // Then:
        await expect(result).rejects.toMatchObject({ cause: error })
        expect(recording.events).toHaveLength(1)
      })

    })

    describe('when a span is active', () => {

      it('should add its ids to the log record', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = sut.traced(id)

        // Then:
        await expect(result).rejects.toMatchObject({ cause: error })
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(idsOf('Target.traced')))
      })

    })

  })

  describe('edge cases', () => {

    describe('when no span is active', () => {

      it('should log the record without ids', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = sut.fetch(id)

        // Then:
        await expect(result).rejects.toMatchObject({ cause: error })
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.not.objectContaining({ trace_id: expect.anything() }))
      })

    })

    describe('when the call is canceled', () => {

      it('should record no event', async () => {
        // Given:
        body.mockRejectedValue(new OperationCanceledIssue({ message: faker.lorem.sentence() }))

        const sut = new Target()

        // When:
        const result = sut.fetch(id)

        // Then:
        await expect(result).rejects.toBeInstanceOf(OperationCanceledIssue)
        expect(recording.events).toEqual([])
      })

    })

  })

  describe('error paths', () => {

    describe('when the hook fails', () => {

      it('should reject with the issue when recording the event fails', async () => {
        // Given:
        TsFoundation.setTelemetry({ telemetry: failing({ event: thrown(new Error('event')) }) })

        const sut = new Target()

        // When:
        const result = sut.fetch(id)

        // Then:
        await expect(result).rejects.toMatchObject({ cause: error })
      })

      it('should log the record without ids when reading them fails', async () => {
        // Given:
        TsFoundation.setTelemetry({ telemetry: failing({ ids: thrown(new Error('ids')) }) })

        const sut = new Target()

        // When:
        const result = sut.traced(id)

        // Then:
        await expect(result).rejects.toMatchObject({ cause: error })
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ trace_id: undefined }))
      })

    })

  })

})
