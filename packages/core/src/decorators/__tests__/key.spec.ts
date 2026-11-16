import { faker } from '@faker-js/faker'
import { describe, expect, it } from 'vitest'

import { TypeFailure } from '../../exceptions'
import { keyOf } from '../lib/key'

class Point {

  constructor (readonly x: number) {}

}

const SHAREABLE: [string, unknown][] = [
  ['a string', 'a'],
  ['a number', 1],
  ['a bigint', 1n],
  ['a boolean', true],
  ['undefined', undefined],
  ['null', null],
  ['a Date', new Date(0)],
  ['a plain object', { a: [1, { b: 'c' }] }],
  ['an object without a prototype', Object.create(null)],
  ['an array', [1, 'a', [null]]],
]

const IDENTITY_KEYED: [string, unknown][] = [
  ['a class instance', new Point(1)],
  ['a Map', new Map()],
  ['a Set', new Set()],
  ['a function', () => undefined],
  ['a symbol', Symbol('a')],
  ['a class instance nested in an object', { point: new Point(1) }],
  ['a function nested in an array', [1, () => undefined]],
]

describe(keyOf.name, () => {

  describe('when the mode is shared', () => {

    it.each(SHAREABLE)('should key %s by value', (_name, value) => {
      expect(keyOf(value, 'shared')).toBe(keyOf(structuredClone(value), 'shared'))
    })

    it('should give the same key as the local mode', () => {
      // Given:
      const value = {
        at: faker.date.recent(),
        id: faker.string.uuid(),
      }

      // When:
      const sut = keyOf(value, 'shared')

      // Then:
      expect(sut).toBe(keyOf(value))
    })

    it.each(IDENTITY_KEYED)('should throw TypeFailure for %s', (_name, value) => {
      expect(() => keyOf(value, 'shared')).toThrow(TypeFailure)
    })

  })

  describe('when the mode is local', () => {

    it('should key a class instance by identity', () => {
      // Given:
      const point = new Point(1)

      // When:
      const sut = keyOf(point)

      // Then:
      expect(sut).toBe(keyOf(point))
      expect(sut).not.toBe(keyOf(new Point(1)))
    })

  })

  describe('when the value is circular', () => {

    it.each(['local', 'shared'] as const)('should throw TypeFailure in %s mode', mode => {
      // Given:
      const value: Record<string, unknown> = {}

      value.self = value

      // When:
      const sut = (): string => keyOf(value, mode)

      // Then:
      expect(sut).toThrow(TypeFailure)
    })

  })

})
