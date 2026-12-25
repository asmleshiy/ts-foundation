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
import { IssueCode, OperationCanceledIssue, RuntimeFailure } from '../../exceptions'
import { Telemetry, TsFoundation } from '../../lifecycle'

import {
  idsOf,
  RecordingTelemetry,
  recordingTelemetry,
} from './telemetry'

const untraced = TsFoundation
  .newScope({ name: 'untraced' })
  .setTelemetry({ telemetry: null })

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

    @Method.TryCatch({ logging: true })
    async logged (key: string): Promise<string> {
      return this.fetch(key)
    }

    @Method.TryCatch({ scope: untraced })
    async untraced (key: string): Promise<string> {
      return body(key)
    }

    @Method.TryCatch()
    async outerOfUntraced (key: string): Promise<string> {
      return this.untraced(key)
    }

    @Method.TryCatch({ resolve: () => undefined })
    async quiet (key: string): Promise<string | undefined> {
      return body(key)
    }

  }

  const eventsNamed = (name: string): unknown[] => recording.events.filter(event => event.name === name)

  const reported = (fn: string): object => ({
    code: IssueCode.Runtime,
    decorator: 'Method.TryCatch',
    error: RuntimeFailure.name,
    function: fn,
    level: 'error',
    name: 'issue.reported',
    scope: 'global',
  })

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
        expect(eventsNamed('exception')).toEqual([{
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
        expect(eventsNamed('exception')).toHaveLength(1)
      })

    })

    describe('when an issue is reported', () => {

      it('should record issue.reported with its code, class and level', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = sut.fetch(id)

        // Then:
        await expect(result).rejects.toMatchObject({ cause: error })
        expect(eventsNamed('issue.reported')).toEqual([reported('Target.fetch')])
      })

      it('should record it once across nested TryCatch decorators that log', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = sut.logged(id)

        // Then:
        await expect(result).rejects.toMatchObject({ cause: error })
        expect(eventsNamed('issue.reported')).toEqual([reported('Target.fetch')])
        expect(log).toHaveBeenCalledOnce()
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

    describe('when no logger is set', () => {

      it('should record issue.reported once, an outer TryCatch not again, logging nothing', async () => {
        // Given:
        TsFoundation.setLogger({ logger: null })

        const sut = new Target()

        // When:
        const result = sut.logged(id)

        // Then:
        await expect(result).rejects.toMatchObject({ cause: error })
        expect(eventsNamed('issue.reported')).toEqual([reported('Target.fetch')])
        expect(log).not.toHaveBeenCalled()
      })

    })

    describe('when the scope of the TryCatch records no telemetry', () => {

      it('should record no event', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = sut.untraced(id)

        // Then:
        await expect(result).rejects.toMatchObject({ cause: error })
        expect(recording.events).toEqual([])
      })

      it('should leave the exception event to an outer TryCatch whose scope has a hook', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = sut.outerOfUntraced(id)

        // Then:
        await expect(result).rejects.toMatchObject({ cause: error })
        expect(eventsNamed('exception')).toEqual([{
          decorator: 'Method.TryCatch',
          error: expect.objectContaining({ cause: error }),
          function: 'Target.outerOfUntraced',
          name: 'exception',
          scope: 'global',
        }])
      })

    })

    describe('when the issue is resolved without logging', () => {

      it('should NOT record issue.reported', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = await sut.quiet(id)

        // Then:
        expect(result).toBeUndefined()
        expect(eventsNamed('issue.reported')).toEqual([])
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
