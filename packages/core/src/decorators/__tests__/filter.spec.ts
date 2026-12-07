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
import { TypeFailure } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'

import { contextOf } from './context'
import { RecordingTelemetry, recordingTelemetry } from './telemetry'

type Run = (this: object, value: string) => Promise<string | undefined>

const PAID = 'paid'

const isPaid = (kind: string): boolean => kind === PAID

describe('Method.Filter', () => {

  let body: Mock
  let recording: RecordingTelemetry
  let value: string

  class Target {

    @Method.Filter({ if: isPaid })
    async handle (kind: string, input: string): Promise<string | undefined> {
      return body(this, kind, input)
    }

    @Method.Filter({ if: isPaid })
    @Method.HashTable()
    async cached (kind: string): Promise<string | undefined> {
      return body(kind)
    }

  }

  beforeEach(() => {
    body = vi.fn()
    recording = recordingTelemetry()
    value = faker.string.alpha(10)
    body.mockResolvedValue(value)
    TsFoundation.setTelemetry({ telemetry: recording.telemetry })
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    TsFoundation.reset()
    vi.resetAllMocks()
  })

  describe('when if returns true', () => {

    it('should run the method with this and its arguments', async () => {
      // Given:
      const sut = new Target()

      // When:
      const result = await sut.handle(PAID, value)

      // Then:
      expect(result).toBe(value)
      expect(body).toHaveBeenCalledWith(sut, PAID, value)
    })

    it('should record no event', async () => {
      // When:
      await new Target().handle(PAID, value)

      // Then:
      expect(recording.events).toEqual([])
    })

  })

  describe('when if returns false', () => {

    it('should resolve to undefined without running the method', async () => {
      // Given:
      const sut = new Target()

      // When:
      const result = await sut.handle('refunded', value)

      // Then:
      expect(result).toBeUndefined()
      expect(body).not.toHaveBeenCalled()
    })

    it('should record a filtered event', async () => {
      // When:
      await new Target().handle('refunded', value)

      // Then:
      expect(recording.events).toEqual([{
        decorator: 'Method.Filter',
        function: 'Target.handle',
        name: 'filtered',
        scope: 'global',
      }])
    })

    it('should reach no decorator below it', async () => {
      // Given:
      const sut = new Target()

      // When:
      await sut.cached('refunded')
      await sut.cached(PAID)

      // Then:
      expect(body).toHaveBeenCalledTimes(1)
      expect(body).toHaveBeenCalledWith(PAID)
    })

  })

  describe('when if throws', () => {

    it('should reject the call with its error without running the method', async () => {
      // Given:
      const error = new Error(faker.lorem.sentence())
      const sut = Fn.Filter({
        if: (): boolean => {
          throw error
        },
      })(async (input: string): Promise<string | undefined> => body(input))

      // When:
      const call = sut(value)

      // Then:
      await expect(call).rejects.toBe(error)
      expect(body).not.toHaveBeenCalled()
    })

  })

  describe('when used as a function wrapper', () => {

    it('should filter the calls of the function and keep its name', async () => {
      // Given:
      const send = async (kind: string): Promise<string | undefined> => body(kind)
      const sut = Fn.Filter({ if: isPaid })(send)

      // When:
      const results = [await sut(PAID), await sut('refunded')]

      // Then:
      expect(results).toEqual([value, undefined])
      expect(sut.name).toBe('send')
    })

  })

  describe('when used as a standard decorator', () => {

    it('should filter the calls and keep the method name', async () => {
      // Given:
      const owner = {}
      const run: Run = async function (this: object, input: string) {
        return body(this, input)
      }
      const sut = Method.Filter({ if: isPaid })(run, contextOf('run', run))

      // When:
      const results = [await sut.call(owner, PAID), await sut.call(owner, 'refunded')]

      // Then:
      expect(results).toEqual([value, undefined])
      expect(body).toHaveBeenCalledWith(owner, PAID)
      expect(sut.name).toBe('run')
    })

  })

  describe('when the args are invalid', () => {

    it.each<[string, unknown]>([
      ['no args', undefined],
      ['an if that is no function', { if: true }],
      ['a scope that is not a scope', {
        if: isPaid,
        scope: { name: 'billing' },
      }],
    ])('should throw TypeFailure for %s', (_case, args) => {
      expect(() => Reflect.apply(Method.Filter, undefined, [args])).toThrow(TypeFailure)
      expect(() => Reflect.apply(Fn.Filter, undefined, [args])).toThrow(TypeFailure)
    })

  })

})
