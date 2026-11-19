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
import { OperationCanceledIssue, TypeFailure } from '../../exceptions'
import {
  Telemetry,
  TelemetryAttributes,
  TsFoundation,
} from '../../lifecycle'

import { contextOf } from './context'
import {
  idsOf,
  RecordingTelemetry,
  recordingTelemetry,
} from './telemetry'

type Read = (this: object, key: string) => string

describe('Method.Trace', () => {

  let body: Mock
  let recording: RecordingTelemetry
  let id: string
  let value: string

  class Target {

    @Method.Trace({ attributes: (key: string) => ({ 'target.id': key }) })
    static async lookup (key: string): Promise<string> {
      return body(key)
    }

    @Method.Trace({ attributes: (key: string) => ({ 'target.id': key }) })
    async fetch (key: string): Promise<string> {
      return body(key)
    }

    @Method.Trace()
    read (key: string): string {
      return body(key)
    }

    @Method.Trace({
      attributes: (): TelemetryAttributes => {
        throw new Error(faker.lorem.word())
      },
    })
    async picky (key: string): Promise<string> {
      return body(key)
    }

  }

  const failingHook = (span: Telemetry['span']): Telemetry => ({
    event: () => undefined,
    ids: () => undefined,
    inject: () => undefined,
    span,
  })

  const thrown = (e: unknown) => (): never => {
    throw e
  }

  const droppingHook: Telemetry['span'] = (_args, run) => {
    try {
      run({ end: () => undefined })
    }
    catch {
      // the hook drops the call's error and fails on its own
    }

    throw new Error('span')
  }

  beforeEach(() => {
    body = vi.fn()
    recording = recordingTelemetry()
    id = faker.string.uuid()
    value = faker.string.alpha(10)
    body.mockReturnValue(value)
    TsFoundation.setTelemetry({ telemetry: recording.telemetry })
  })

  afterEach(() => {
    TsFoundation.reset()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when a method is called', () => {

      it('should open a span named after the class and method', async () => {
        // Given:
        const sut = new Target()

        // When:
        await sut.fetch(id)

        // Then:
        expect(recording.spans).toEqual([{
          attributes: { 'target.id': id },
          function: 'Target.fetch',
          name: 'Target.fetch',
          scope: 'global',
        }])
      })

      it('should resolve to the method\'s result and end the span as ok', async () => {
        // Given:
        const sut = new Target()

        // When:
        const result = await sut.fetch(id)

        // Then:
        expect(result).toBe(value)
        expect(body).toHaveBeenCalledExactlyOnceWith(id)
        expect(recording.outcomes).toEqual([{ status: 'ok' }])
      })

      it('should keep the span active for the code it calls', async () => {
        // Given:
        body.mockImplementation(async () => recording.telemetry.ids())

        const sut = new Target()

        // When:
        const result = await sut.fetch(id)

        // Then:
        expect(result).toEqual(idsOf('Target.fetch'))
      })

    })

    describe('when the method is synchronous', () => {

      it('should return its result and end the span as ok', () => {
        // Given:
        const sut = new Target()

        // When:
        const result = sut.read(id)

        // Then:
        expect(result).toBe(value)
        expect(recording.outcomes).toEqual([{ status: 'ok' }])
      })

    })

    describe('when the method is static', () => {

      it('should name the span after the class', async () => {
        // When:
        await Target.lookup(id)

        // Then:
        expect(recording.spans.map(span => span.name)).toEqual(['Target.lookup'])
      })

    })

    describe('when a function is wrapped', () => {

      it('should name the span after the function', async () => {
        // Given:
        const sut = Fn.Trace()(async function load (key: string): Promise<string> {
          return body(key)
        })

        // When:
        await sut(id)

        // Then:
        expect(recording.spans.map(span => span.name)).toEqual(['load'])
      })

    })

    describe('when its scope has its own hook', () => {

      it('should open the span on that hook', async () => {
        // Given:
        const own = recordingTelemetry()
        const scope = TsFoundation
          .newScope({ name: faker.string.alpha(8) })
          .setTelemetry({ telemetry: own.telemetry })
        const sut = scope.Fn.Trace()(async (key: string): Promise<string> => body(key))

        // When:
        await sut(id)

        // Then:
        expect(own.spans).toEqual([expect.objectContaining({ scope: scope.name })])
        expect(recording.spans).toEqual([])
      })

    })

    describe('when applied as a standard decorator', () => {

      it('should open a span named after the method', () => {
        // Given:
        const run: Read = (key: string): string => body(key)
        const sut = Method.Trace()(run, contextOf('run', run))

        // When:
        sut.call({}, id)

        // Then:
        expect(recording.spans.map(span => span.name)).toEqual(['Object.run'])
      })

    })

  })

  describe('edge cases', () => {

    describe('when attributes throws', () => {

      it('should open the span without attributes', async () => {
        // Given:
        const sut = new Target()

        // When:
        await sut.picky(id)

        // Then:
        expect(recording.spans).toEqual([expect.objectContaining({ attributes: {} })])
      })

    })

    describe('when no attributes are given', () => {

      it('should open the span without attributes', () => {
        // Given:
        const sut = new Target()

        // When:
        sut.read(id)

        // Then:
        expect(recording.spans).toEqual([expect.objectContaining({ attributes: {} })])
      })

    })

    describe('when the method is called without this', () => {

      it('should name the span after the method', () => {
        // Given:
        const { read: sut } = new Target()

        // When:
        Reflect.apply(sut, undefined, [id])

        // Then:
        expect(recording.spans.map(span => span.name)).toEqual(['read'])
      })

    })

    describe('when the method is called with a this without a class', () => {

      it('should name the span after the method', () => {
        // Given:
        const { read: sut } = new Target()

        // When:
        Reflect.apply(sut, Object.create(null), [id])

        // Then:
        expect(recording.spans.map(span => span.name)).toEqual(['read'])
      })

    })

    describe('when no hook is set', () => {

      it('should call the method without a span', async () => {
        // Given:
        TsFoundation.reset()

        const sut = new Target()

        // When:
        const result = await sut.fetch(id)

        // Then:
        expect(result).toBe(value)
        expect(recording.spans).toEqual([])
      })

    })

    describe('when the scope\'s telemetry is null', () => {

      it('should call the method without a span', async () => {
        // Given:
        const scope = TsFoundation
          .newScope({ name: faker.string.alpha(8) })
          .setTelemetry({ telemetry: null })
        const sut = scope.Fn.Trace()(async (key: string): Promise<string> => body(key))

        // When:
        const result = await sut(id)

        // Then:
        expect(result).toBe(value)
        expect(recording.spans).toEqual([])
      })

    })

  })

  describe('error paths', () => {

    describe('when the method rejects', () => {

      it('should reject with its error and end the span with it', async () => {
        // Given:
        const error = new Error(faker.lorem.sentence())

        body.mockRejectedValue(error)

        const sut = new Target()

        // When:
        const result = sut.fetch(id)

        // Then:
        await expect(result).rejects.toBe(error)
        expect(recording.outcomes).toEqual([{
          error,
          status: 'error',
        }])
      })

    })

    describe('when the method throws', () => {

      it('should throw its error and end the span with it', () => {
        // Given:
        const error = new Error(faker.lorem.sentence())

        body.mockImplementation(thrown(error))

        const sut = new Target()

        // When:
        const call = (): string => sut.read(id)

        // Then:
        expect(call).toThrow(error)
        expect(recording.outcomes).toEqual([{
          error,
          status: 'error',
        }])
      })

    })

    describe('when the call is canceled', () => {

      it('should end the span as canceled', async () => {
        // Given:
        const issue = new OperationCanceledIssue({ message: faker.lorem.sentence() })

        body.mockRejectedValue(issue)

        const sut = new Target()

        // When:
        const result = sut.fetch(id)

        // Then:
        await expect(result).rejects.toBe(issue)
        expect(recording.outcomes).toEqual([{
          error: issue,
          status: 'canceled',
        }])
      })

    })

    describe('when the hook fails', () => {

      it.each<[string, Telemetry['span']]>([
        ['before running the call', thrown(new Error('span'))],
        ['after running the call', (_args, run) => {
          run({ end: () => undefined })

          throw new Error('span')
        }],
        ['to end the span', (_args, run) => run({ end: thrown(new Error('end')) })],
      ])('should resolve to the method\'s result once for a hook failing %s', async (_case, span) => {
        // Given:
        TsFoundation.setTelemetry({ telemetry: failingHook(span) })

        const sut = new Target()

        // When:
        const result = await sut.fetch(id)

        // Then:
        expect(result).toBe(value)
        expect(body).toHaveBeenCalledOnce()
      })

      it('should throw the method\'s own error for a hook failing after it threw', () => {
        // Given:
        const error = new Error(faker.lorem.sentence())

        body.mockImplementation(thrown(error))
        TsFoundation.setTelemetry({ telemetry: failingHook(droppingHook) })

        const sut = new Target()

        // When:
        const call = (): string => sut.read(id)

        // Then:
        expect(call).toThrow(error)
        expect(body).toHaveBeenCalledOnce()
      })

    })

    describe('when the args are invalid', () => {

      it.each<[string, unknown]>([
        ['attributes that is not a function', { attributes: 'target.id' }],
        ['a scope that is not a scope', { scope: { name: 'billing' } }],
      ])('should throw TypeFailure for %s', (_case, args) => {
        expect(() => Reflect.apply(Method.Trace, undefined, [args])).toThrow(TypeFailure)
      })

    })

  })

})
