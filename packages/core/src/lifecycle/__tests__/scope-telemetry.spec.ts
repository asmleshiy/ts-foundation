import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import {
  Telemetry,
  TsFoundation,
  TsFoundationScope,
} from '..'
import { globalScope } from '../lib/scope'

describe('the telemetry hook of a scope', () => {

  let telemetry: Telemetry
  let own: Telemetry
  let scope: TsFoundationScope

  const hook = (): Telemetry => ({
    event: () => undefined,
    ids: () => undefined,
    inject: () => undefined,
    span: (_args, run) => run({ end: () => undefined }),
  })

  beforeEach(() => {
    telemetry = hook()
    own = hook()
    scope = TsFoundation.newScope({ name: faker.string.alpha(8) })
  })

  afterEach(() => {
    TsFoundation.reset()
  })

  describe('the global scope', () => {

    describe('when nothing is set', () => {

      it('should have no hook', () => {
        expect(globalScope().telemetry).toBeUndefined()
      })

    })

    describe('when a hook is set', () => {

      it('should hold it and return the scope', () => {
        // When:
        const result = TsFoundation.setTelemetry({ telemetry })

        // Then:
        expect(result).toBe(globalScope())
        expect(globalScope().telemetry).toBe(telemetry)
      })

      it.each<[string, Telemetry | null | undefined]>([
        ['null', null],
        ['undefined', undefined],
      ])('should have no hook once set as %s', (_case, value) => {
        // Given:
        TsFoundation.setTelemetry({ telemetry })

        // When:
        TsFoundation.setTelemetry({ telemetry: value })

        // Then:
        expect(globalScope().telemetry).toBeUndefined()
      })

    })

    describe('when reset', () => {

      it('should remove its hook', () => {
        // Given:
        TsFoundation.setTelemetry({ telemetry })

        // When:
        TsFoundation.reset()

        // Then:
        expect(globalScope().telemetry).toBeUndefined()
      })

    })

  })

  describe('a new scope', () => {

    describe('when it has no hook', () => {

      it('should use the global scope\'s', () => {
        // When:
        TsFoundation.setTelemetry({ telemetry })

        // Then:
        expect(scope.telemetry).toBe(telemetry)
      })

    })

    describe('when it has its own hook', () => {

      it('should use it over the global one', () => {
        // Given:
        TsFoundation.setTelemetry({ telemetry })

        // When:
        const result = scope.setTelemetry({ telemetry: own })

        // Then:
        expect(result).toBe(scope)
        expect(scope.telemetry).toBe(own)
        expect(globalScope().telemetry).toBe(telemetry)
      })

    })

    describe('when its hook is null', () => {

      it('should have none while the global scope has one', () => {
        // Given:
        TsFoundation.setTelemetry({ telemetry })

        // When:
        scope.setTelemetry({ telemetry: null })

        // Then:
        expect(scope.telemetry).toBeUndefined()
      })

    })

    describe('when its hook is set back to undefined', () => {

      it('should use the global scope\'s again', () => {
        // Given:
        TsFoundation.setTelemetry({ telemetry })
        scope.setTelemetry({ telemetry: own })

        // When:
        scope.setTelemetry({ telemetry: undefined })

        // Then:
        expect(scope.telemetry).toBe(telemetry)
      })

    })

    describe('when reset', () => {

      it('should use the global scope\'s again', () => {
        // Given:
        TsFoundation.setTelemetry({ telemetry })
        scope.setTelemetry({ telemetry: null })

        // When:
        scope.reset()

        // Then:
        expect(scope.telemetry).toBe(telemetry)
      })

    })

  })

})
