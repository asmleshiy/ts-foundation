import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  Logger,
  Telemetry,
  TsFoundation,
  TsFoundationScope,
} from '..'
import { Fn } from '../../decorators'
import { RecordingTelemetry, recordingTelemetry } from '../../decorators/__tests__/telemetry'
import { IssueTransformer, TypeFailure } from '../../exceptions'
import { globalScope } from '../lib/scope'

describe('TsFoundation.scopes', () => {

  let first: TsFoundationScope
  let second: TsFoundationScope
  let logger: Logger
  let own: Logger
  let telemetry: Telemetry
  let transformer: IssueTransformer
  let recording: RecordingTelemetry

  const skipIn = async (scope: TsFoundationScope): Promise<unknown> => Fn.Filter({
    if: () => false,
    scope,
  })(async (): Promise<string | undefined> => faker.string.alpha(8))()

  beforeEach(() => {
    first = TsFoundation.newScope({ name: faker.string.alpha(8) })
    second = TsFoundation.newScope({ name: faker.string.alpha(8) })
    logger = { log: vi.fn() }
    own = { log: vi.fn() }
    recording = recordingTelemetry()
    telemetry = recording.telemetry
    transformer = () => undefined
  })

  afterEach(() => {
    first.reset()
    second.reset()
    TsFoundation.reset()
    vi.restoreAllMocks()
  })

  describe('happy path', () => {

    describe('when a logger is set', () => {

      it('should set it on the global scope and each scope listed', () => {
        // Given:
        first.setLogger({ logger: own })
        second.setLogger({ logger: own })

        // When:
        TsFoundation
          .scopes([first, second])
          .setLogger({ logger })

        // Then:
        expect([globalScope().logger, first.logger, second.logger]).toEqual([logger, logger, logger])
      })

    })

    describe('when calls are chained', () => {

      it('should set each value on every scope listed', () => {
        // When:
        TsFoundation
          .scopes([first])
          .setLogger({ logger })
          .setTransformers({ transformers: [transformer] })
          .setTelemetry({ telemetry })

        // Then:
        expect(first.logger).toBe(logger)
        expect(first.transformers).toEqual([transformer])
        expect(first.telemetry).toBe(telemetry)
      })

      it('should return the same builder from every setter', () => {
        // Given:
        const sut = TsFoundation.scopes([first])

        // When:
        const returned = sut.setLogger({ logger })

        // Then:
        expect(returned).toBe(sut)
      })

    })

    describe('when one telemetry hook is set on several scopes', () => {

      it('should share it, its events carrying each scope\'s name', async () => {
        // Given:
        TsFoundation
          .scopes([first, second])
          .setTelemetry({ telemetry })

        // When:
        await skipIn(first)
        await skipIn(second)

        // Then:
        expect(recording.events.map(({ scope }) => scope)).toEqual([first.name, second.name])
      })

    })

  })

  describe('edge cases', () => {

    describe('when a scope is listed twice, or the global scope is listed', () => {

      it('should set each scope once', () => {
        // Given:
        const setFirst = vi.spyOn(first, 'setLogger')
        const setGlobal = vi.spyOn(globalScope(), 'setLogger')

        // When:
        TsFoundation
          .scopes([first, globalScope(), first])
          .setLogger({ logger })

        // Then:
        expect(setFirst).toHaveBeenCalledOnce()
        expect(setGlobal).toHaveBeenCalledOnce()
      })

    })

    describe('when the list is empty', () => {

      it('should set the global scope only', () => {
        // Given:
        first.setLogger({ logger: own })

        // When:
        TsFoundation
          .scopes([])
          .setLogger({ logger })

        // Then:
        expect(globalScope().logger).toBe(logger)
        expect(first.logger).toBe(own)
      })

    })

    describe('when a value is set as undefined', () => {

      it('should send the global scope back to its default and each scope listed back to the global scope\'s', () => {
        // Given:
        first.setLogger({ logger: own })
        TsFoundation.setLogger({ logger })

        // When:
        TsFoundation
          .scopes([first])
          .setLogger({ logger: undefined })

        // Then:
        expect(globalScope().logger).not.toBe(logger)
        expect(first.logger).toBe(globalScope().logger)
      })

    })

  })

  describe('error paths', () => {

    describe('when the list is not an array of scopes', () => {

      it.each<[string, unknown]>([
        ['not an array', {}],
        ['an array holding a non-scope', [{}]],
      ])('should throw TypeFailure for %s', (_case, scopes) => {
        // When:
        const call = (): unknown => Reflect.apply(TsFoundation.scopes, undefined, [scopes])

        // Then:
        expect(call).toThrow(TypeFailure)
      })

    })

    describe('when the transformers are invalid', () => {

      it('should throw TypeFailure and set no scope', () => {
        // Given:
        first.setTransformers({ transformers: [transformer] })

        const sut = TsFoundation.scopes([first])

        // When:
        const call = (): unknown => Reflect.apply(sut.setTransformers, undefined, [{ transformers: ['not a function'] }])

        // Then:
        expect(call).toThrow(TypeFailure)
        expect(globalScope().transformers).toEqual([])
        expect(first.transformers).toEqual([transformer])
      })

    })

  })

})
