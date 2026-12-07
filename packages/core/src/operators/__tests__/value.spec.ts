import { faker } from '@faker-js/faker'
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { Value } from '..'
import {
  ConditionFailure,
  EmptyFailure,
  NilResultFailure,
  NotFoundFailure,
  OperationCanceledIssue,
} from '../../exceptions'

const TRUTHY = Object.freeze([true, 'yes', 'false', '0', 1, -1, {}, [], new Date('invalid')])

const FALSY = Object.freeze([false, '', 0, -0, 0n, Number.NaN, null, undefined])

const NOT_FILLED = Object.freeze([[], null, undefined, 'text', { length: 1 }])

describe(Value.name, () => {

  let value: string
  let array: string[]

  beforeEach(() => {
    value = faker.lorem.word()
    array = faker.helpers.multiple(() => faker.lorem.word(), { count: { min: 2, max: 5 } })
  })

  describe('present', () => {

    it('should return a present value', () => {
      expect(Value.present(value)).toBe(value)
    })

    it.each([0, '', false, Number.NaN])('should return the falsy value %s', falsy => {
      expect(Value.present(falsy)).toBe(falsy)
    })

    it.each([null, undefined])('should throw NilResultFailure for %s', nil => {
      expect(() => Value.present(nil)).toThrow(NilResultFailure)
    })

  })

  describe('nonEmpty', () => {

    it('should return the same array', () => {
      expect(Value.nonEmpty(array)).toBe(array)
    })

    it.each(NOT_FILLED)('should throw EmptyFailure for %j', list => {
      expect(() => Value.nonEmpty(list as never)).toThrow(EmptyFailure)
    })

  })

  describe('first', () => {

    it('should return the first element', () => {
      expect(Value.first(array)).toBe(array[0])
    })

    it.each([null, undefined])('should return a first element that is %s as is', nil => {
      expect(Value.first([nil, value])).toBe(nil)
    })

    it.each(NOT_FILLED)('should throw EmptyFailure for %j', list => {
      expect(() => Value.first(list as never)).toThrow(EmptyFailure)
    })

  })

  describe('last', () => {

    it('should return the last element', () => {
      expect(Value.last(array)).toBe(array.at(-1))
    })

    it.each([null, undefined])('should return a last element that is %s as is', nil => {
      expect(Value.last([value, nil])).toBe(nil)
    })

    it.each(NOT_FILLED)('should throw EmptyFailure for %j', list => {
      expect(() => Value.last(list as never)).toThrow(EmptyFailure)
    })

  })

  describe('truthy', () => {

    it.each(TRUTHY)('should return %s', truthy => {
      expect(Value.truthy(truthy)).toBe(truthy)
    })

    it.each(FALSY)('should throw ConditionFailure for %s', falsy => {
      expect(() => Value.truthy(falsy)).toThrow(ConditionFailure)
    })

  })

  describe('falsy', () => {

    it.each(FALSY)('should return %s', falsy => {
      expect(Value.falsy(falsy)).toBe(falsy)
    })

    it.each(TRUTHY)('should throw ConditionFailure for %s', truthy => {
      expect(() => Value.falsy(truthy)).toThrow(ConditionFailure)
    })

  })

  describe('in a promise chain', () => {

    it('should pass a value through', async () => {
      await expect(Promise.resolve(value).then(Value.present)).resolves.toBe(value)
    })

    it('should reject with the issue', async () => {
      await expect(Promise.resolve([]).then(Value.nonEmpty)).rejects.toBeInstanceOf(EmptyFailure)
    })

    it('should read only the first argument', () => {
      expect(array.map(Value.present)).toEqual(array)
    })

  })

  describe('or', () => {

    it('should throw the given issue from every guard', () => {
      // Given:
      const guards = Value.or(() => new NotFoundFailure())

      // Then:
      expect(() => guards.present(null)).toThrow(NotFoundFailure)
      expect(() => guards.nonEmpty([])).toThrow(NotFoundFailure)
      expect(() => guards.first([])).toThrow(NotFoundFailure)
      expect(() => guards.last([])).toThrow(NotFoundFailure)
      expect(() => guards.truthy(false)).toThrow(NotFoundFailure)
      expect(() => guards.falsy(true)).toThrow(NotFoundFailure)
    })

    it('should throw the issue the factory builds', () => {
      // When:
      const guard = Value.or(() => new NotFoundFailure({ message: value })).present

      // Then:
      expect(() => guard(undefined)).toThrow(value)
    })

    it('should not call the factory when a check passes', () => {
      // Given:
      const factory = vi.fn(() => new NotFoundFailure())

      // When:
      Value.or(factory).present(value)

      // Then:
      expect(factory).not.toHaveBeenCalled()
    })

    it('should call the factory once per failure', () => {
      // Given:
      const factory = vi.fn(() => new NotFoundFailure())
      const guards = Value.or(factory)

      // When:
      expect(() => guards.present(null)).toThrow(NotFoundFailure)
      expect(() => guards.present(null)).toThrow(NotFoundFailure)

      // Then:
      expect(factory).toHaveBeenCalledTimes(2)
    })

    it('should return a frozen set', () => {
      expect(Object.isFrozen(Value.or(() => new NotFoundFailure()))).toBe(true)
    })

    it('should return the value when a check passes', () => {
      expect(Value.or(() => new NotFoundFailure()).first(array)).toBe(array[0])
    })

  })

  describe('canceled', () => {

    it('should throw OperationCanceledIssue from every guard', () => {
      expect(() => Value.canceled.present(null)).toThrow(OperationCanceledIssue)
      expect(() => Value.canceled.nonEmpty(undefined)).toThrow(OperationCanceledIssue)
      expect(() => Value.canceled.first([])).toThrow(OperationCanceledIssue)
      expect(() => Value.canceled.last([])).toThrow(OperationCanceledIssue)
      expect(() => Value.canceled.truthy(0)).toThrow(OperationCanceledIssue)
      expect(() => Value.canceled.falsy(1)).toThrow(OperationCanceledIssue)
    })

    it('should return the same frozen set on each read', () => {
      expect(Value.canceled).toBe(Value.canceled)
      expect(Object.isFrozen(Value.canceled)).toBe(true)
    })

    it('should return the value when a check passes', () => {
      expect(Value.canceled.nonEmpty(array)).toBe(array)
    })

  })

  describe('asPartial', () => {

    it('should return the same object', () => {
      // Given:
      const data = { value }

      // Then:
      expect(Value.asPartial(data)).toBe(data)
    })

    it('should return an empty object for undefined', () => {
      expect(Value.asPartial()).toEqual({})
    })

  })

})
