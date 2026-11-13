import { faker } from '@faker-js/faker'
import {
  ConditionFailure,
  EmptyArrayFailure,
  NilResultFailure,
  OperationCanceledIssue,
  Value,
} from '@ts-foundation/core'
import { describe, expect, it } from 'vitest'

describe(Value.name, () => {

  describe('orThrowNilResult', () => {

    it('should return a present value', () => {
      // Given:
      const value = faker.string.uuid()

      // Then:
      expect(Value.orThrowNilResult(value)).toBe(value)
    })

    it.each([null, undefined])('should throw NilResultFailure for %s', value => {
      expect(() => Value.orThrowNilResult(value)).toThrow(NilResultFailure)
    })

  })

  describe('trueOrThrowCondition', () => {

    it.each([true, 'yes', 1])('should return true for %j', value => {
      expect(Value.trueOrThrowCondition(value)).toBe(true)
    })

    it.each([false, 'no', 0])('should throw ConditionFailure for %j', value => {
      expect(() => Value.trueOrThrowCondition(value)).toThrow(ConditionFailure)
    })

  })

  describe('falseOrThrowCondition', () => {

    it.each([false, 'no', 0])('should return false for %j', value => {
      expect(Value.falseOrThrowCondition(value)).toBe(false)
    })

    it.each([true, 'yes', 1])('should throw ConditionFailure for %j', value => {
      expect(() => Value.falseOrThrowCondition(value)).toThrow(ConditionFailure)
    })

  })

  describe('orThrowEmptyArray', () => {

    it('should return a non-empty array', () => {
      // Given:
      const value = [faker.string.uuid()]

      // Then:
      expect(Value.orThrowEmptyArray(value)).toBe(value)
    })

    it('should throw EmptyArrayFailure for an empty array', () => {
      expect(() => Value.orThrowEmptyArray([])).toThrow(EmptyArrayFailure)
    })

  })

  describe('firstOrThrowEmptyArray', () => {

    it('should return the first element', () => {
      // Given:
      const [first, second] = [faker.string.uuid(), faker.string.uuid()]

      // Then:
      expect(Value.firstOrThrowEmptyArray([first, second])).toBe(first)
    })

    it('should throw NilResultFailure for an empty array', () => {
      expect(() => Value.firstOrThrowEmptyArray([])).toThrow(NilResultFailure)
    })

  })

  describe('lastOrThrowEmptyArray', () => {

    it('should return the last element', () => {
      // Given:
      const [first, second] = [faker.string.uuid(), faker.string.uuid()]

      // Then:
      expect(Value.lastOrThrowEmptyArray([first, second])).toBe(second)
    })

    it('should throw NilResultFailure for an empty array', () => {
      expect(() => Value.lastOrThrowEmptyArray([])).toThrow(NilResultFailure)
    })

  })

  describe('notNilOrThrowCanceled', () => {

    it('should return a present value', () => {
      // Given:
      const value = faker.string.uuid()

      // Then:
      expect(Value.notNilOrThrowCanceled(value)).toBe(value)
    })

    it.each([null, undefined])('should throw OperationCanceledIssue for %s', value => {
      expect(() => Value.notNilOrThrowCanceled(value)).toThrow(OperationCanceledIssue)
    })

  })

  describe('arrayNotEmptyOrThrowCanceled', () => {

    it('should return a non-empty array', () => {
      // Given:
      const value = [faker.string.uuid()]

      // Then:
      expect(Value.arrayNotEmptyOrThrowCanceled(value)).toBe(value)
    })

    it('should throw OperationCanceledIssue for an empty array', () => {
      expect(() => Value.arrayNotEmptyOrThrowCanceled([])).toThrow(OperationCanceledIssue)
    })

  })

  describe('falseOrThrowCanceled', () => {

    it('should return false for a falsy value', () => {
      expect(Value.falseOrThrowCanceled(false)).toBe(false)
    })

    it('should throw OperationCanceledIssue for a truthy value', () => {
      expect(() => Value.falseOrThrowCanceled(true)).toThrow(OperationCanceledIssue)
    })

  })

  describe('trueOrThrowCanceled', () => {

    it('should NOT throw for a truthy value', () => {
      expect(() => Value.trueOrThrowCanceled(true)).not.toThrow()
    })

    it('should throw OperationCanceledIssue for a falsy value', () => {
      expect(() => Value.trueOrThrowCanceled(false)).toThrow(OperationCanceledIssue)
    })

  })

  describe('asPartial', () => {

    it('should return the given object', () => {
      // Given:
      const value = { id: faker.string.uuid() }

      // Then:
      expect(Value.asPartial(value)).toBe(value)
    })

    it('should return an empty object for undefined', () => {
      expect(Value.asPartial()).toEqual({})
    })

  })

})
