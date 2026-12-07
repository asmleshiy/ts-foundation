import { runInNewContext } from 'node:vm'

import { type } from 'arktype'
import { describe, expect, it } from 'vitest'

import {
  isFiniteNumber,
  isObject,
  isPlainObject,
  isStandardSchema,
  isValidDate,
} from '..'

class Entity {

  id = 1

}

const foreignObject: unknown = runInNewContext('({ id: 1 })')

const foreignDate: unknown = runInNewContext('new Date(0)')

describe(isObject.name, () => {

  it.each([
    ['an object literal', {}],
    ['an array', []],
    ['a Date', new Date()],
    ['a Map', new Map()],
    ['a class instance', new Entity()],
    ['a boxed number', Object(1)],
    ['a promise', Promise.resolve()],
    ['an object without a prototype', Object.create(null)],
    ['an object from another realm', foreignObject],
  ])('should return true for %s', (_, value) => {
    expect(isObject(value)).toBe(true)
  })

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'text'],
    ['a number', 1],
    ['a boolean', true],
    ['a bigint', 1n],
    ['a symbol', Symbol('id')],
    ['a function', () => undefined],
    ['a class', Entity],
  ])('should return false for %s', (_, value) => {
    expect(isObject(value)).toBe(false)
  })

})

describe(isPlainObject.name, () => {

  it.each([
    ['an empty object literal', {}],
    ['an object literal', { id: 1 }],
    ['a spread', { ...{ id: 1 } }],
    ['a parsed JSON object', JSON.parse('{"id":1}')],
    ['an object without a prototype', Object.create(null)],
  ])('should return true for %s', (_, value) => {
    expect(isPlainObject(value)).toBe(true)
  })

  it.each([
    ['null', null],
    ['a string', 'text'],
    ['an array', []],
    ['a Date', new Date()],
    ['a Map', new Map()],
    ['a Set', new Set()],
    ['a RegExp', /id/],
    ['an Error', new Error('failed')],
    ['a promise', Promise.resolve()],
    ['a boxed number', Object(1)],
    ['a class instance', new Entity()],
    ['an object with an object prototype', Object.create({})],
    ['an object from another realm', foreignObject],
    ['a function', () => undefined],
  ])('should return false for %s', (_, value) => {
    expect(isPlainObject(value)).toBe(false)
  })

})

describe(isFiniteNumber.name, () => {

  it.each([0, -0, 1.5, -1e300, 2 ** 60, Number.MAX_VALUE, Number.MIN_VALUE])('should return true for %s', value => {
    expect(isFiniteNumber(value)).toBe(true)
  })

  it.each([
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['-Infinity', Number.NEGATIVE_INFINITY],
    ['a numeric string', '1'],
    ['a bigint', 1n],
    ['a boxed number', Object(1)],
    ['null', null],
    ['a boolean', true],
  ])('should return false for %s', (_, value) => {
    expect(isFiniteNumber(value)).toBe(false)
  })

})

describe(isValidDate.name, () => {

  it.each([
    ['now', new Date()],
    ['the epoch', new Date(0)],
    ['a date before 1970', new Date(-1)],
    ['the latest date', new Date(8.64e15)],
    ['a Date subclass instance', new class extends Date {}(0)],
  ])('should return true for %s', (_, value) => {
    expect(isValidDate(value)).toBe(true)
  })

  it.each([
    ['an invalid date', new Date('junk')],
    ['a date from NaN', new Date(Number.NaN)],
    ['a date out of range', new Date(8.64e15 + 1)],
    ['a date string', '2024-01-01'],
    ['a timestamp', 0],
    ['null', null],
    ['a Date from another realm', foreignDate],
  ])('should return false for %s', (_, value) => {
    expect(isValidDate(value)).toBe(false)
  })

  it('should return false, not throw, for an object with the Date prototype only', () => {
    expect(isValidDate(Object.create(Date.prototype))).toBe(false)
  })

})

describe(isStandardSchema.name, () => {

  const validate = (value: unknown): { value: unknown } => ({ value })

  it.each<[string, unknown]>([
    ['an object carrying ~standard', { '~standard': { validate } }],
    ['an ArkType type, a function', type('string')],
    ['a function carrying ~standard', Object.assign(() => undefined, { '~standard': { validate } })],
  ])('should return true for %s', (_, value) => {
    expect(isStandardSchema(value)).toBe(true)
  })

  it.each<[string, unknown]>([
    ['null', null],
    ['a plain function', (value: unknown) => value],
    ['an object without ~standard', { validate }],
    ['a ~standard that is no object', { '~standard': validate }],
    ['a ~standard of null', { '~standard': null }],
    ['a ~standard without validate', { '~standard': { vendor: 'test' } }],
    ['a validate that is no function', { '~standard': { validate: true } }],
    ['a string', '~standard'],
  ])('should return false for %s', (_, value) => {
    expect(isStandardSchema(value)).toBe(false)
  })

})
