import { faker } from '@faker-js/faker'
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import { Value } from '..'
import {
  ConditionFailure,
  EmptyFailure,
  NilResultFailure,
  OperationCanceledIssue,
} from '../../exceptions'

describe(Value.name, () => {

  let value: string
  let array: number[]

  beforeEach(() => {
    value = faker.lorem.word()
    array = faker.helpers.multiple(() => faker.number.int(), { count: { min: 1, max: 5 } })
  })

  describe('orThrowNilResult', () => {

    it('should return a present value', () => {
      expect(Value.orThrowNilResult(value)).toBe(value)
    })

    it.each([0, '', false])('should return the falsy value %j', falsy => {
      expect(Value.orThrowNilResult(falsy)).toBe(falsy)
    })

    it.each([null, undefined])('should throw NilResultFailure for %s', nil => {
      expect(() => Value.orThrowNilResult(nil)).toThrow(NilResultFailure)
    })

  })

  describe('voidOrThrowNilResult', () => {

    it('should return nothing for a present value', () => {
      expect(Value.voidOrThrowNilResult(value)).toBeUndefined()
    })

    it.each([null, undefined])('should throw NilResultFailure for %s', nil => {
      expect(() => Value.voidOrThrowNilResult(nil)).toThrow(NilResultFailure)
    })

  })

  describe('trueOrThrowCondition', () => {

    it.each([true, 'yes', 'false', '0', 1, {}])('should return true for %j', truthy => {
      expect(Value.trueOrThrowCondition(truthy)).toBe(true)
    })

    it.each([false, '', 0, Number.NaN, null, undefined])('should throw ConditionFailure for %j', falsy => {
      expect(() => Value.trueOrThrowCondition(falsy)).toThrow(ConditionFailure)
    })

  })

  describe('falseOrThrowCondition', () => {

    it.each([false, '', 0, Number.NaN, null, undefined])('should return false for %j', falsy => {
      expect(Value.falseOrThrowCondition(falsy)).toBe(false)
    })

    it.each([true, 'yes', 'false', '0', 1, {}])('should throw ConditionFailure for %j', truthy => {
      expect(() => Value.falseOrThrowCondition(truthy)).toThrow(ConditionFailure)
    })

  })

  describe('orThrowEmptyArray', () => {

    it('should return the same non-empty array', () => {
      expect(Value.orThrowEmptyArray(array)).toBe(array)
    })

    it('should throw EmptyFailure for an empty array', () => {
      expect(() => Value.orThrowEmptyArray([])).toThrow(EmptyFailure)
    })

  })

  describe('firstOrThrowEmptyArray', () => {

    it('should return the first element', () => {
      expect(Value.firstOrThrowEmptyArray([value, faker.lorem.word()])).toBe(value)
    })

    it('should throw EmptyFailure for an empty array', () => {
      expect(() => Value.firstOrThrowEmptyArray([])).toThrow(EmptyFailure)
    })

    it.each([null, undefined])('should throw NilResultFailure when the first element is %s', nil => {
      expect(() => Value.firstOrThrowEmptyArray([nil, value])).toThrow(NilResultFailure)
    })

  })

  describe('lastOrThrowEmptyArray', () => {

    it('should return the last element', () => {
      expect(Value.lastOrThrowEmptyArray([faker.lorem.word(), value])).toBe(value)
    })

    it('should throw EmptyFailure for an empty array', () => {
      expect(() => Value.lastOrThrowEmptyArray([])).toThrow(EmptyFailure)
    })

    it.each([null, undefined])('should throw NilResultFailure when the last element is %s', nil => {
      expect(() => Value.lastOrThrowEmptyArray([value, nil])).toThrow(NilResultFailure)
    })

  })

  describe('notNilOrThrowCanceled', () => {

    it('should return a present value', () => {
      expect(Value.notNilOrThrowCanceled(value)).toBe(value)
    })

    it.each([null, undefined])('should throw OperationCanceledIssue for %s', nil => {
      expect(() => Value.notNilOrThrowCanceled(nil)).toThrow(OperationCanceledIssue)
    })

  })

  describe('arrayNotEmptyOrThrowCanceled', () => {

    it('should return the same non-empty array', () => {
      expect(Value.arrayNotEmptyOrThrowCanceled(array)).toBe(array)
    })

    it.each([[], null, undefined])('should throw OperationCanceledIssue for %j', empty => {
      expect(() => Value.arrayNotEmptyOrThrowCanceled(empty)).toThrow(OperationCanceledIssue)
    })

  })

  describe('falseOrThrowCanceled', () => {

    it.each([false, '', 0, Number.NaN, null, undefined])('should return false for %j', falsy => {
      expect(Value.falseOrThrowCanceled(falsy)).toBe(false)
    })

    it.each([true, 'yes', 'false', '0', 1, {}])('should throw OperationCanceledIssue for %j', truthy => {
      expect(() => Value.falseOrThrowCanceled(truthy)).toThrow(OperationCanceledIssue)
    })

  })

  describe('trueOrThrowCanceled', () => {

    it.each([true, 'yes', 'false', '0', 1, {}])('should return true for %j', truthy => {
      expect(Value.trueOrThrowCanceled(truthy)).toBe(true)
    })

    it.each([false, '', 0, Number.NaN, null, undefined])('should throw OperationCanceledIssue for %j', falsy => {
      expect(() => Value.trueOrThrowCanceled(falsy)).toThrow(OperationCanceledIssue)
    })

  })

  describe('asPartial', () => {

    it('should return the given object', () => {
      // Given:
      const input = { value }

      // Then:
      expect(Value.asPartial(input)).toBe(input)
    })

    it('should return an empty object for undefined', () => {
      expect(Value.asPartial()).toEqual({})
    })

  })

})
