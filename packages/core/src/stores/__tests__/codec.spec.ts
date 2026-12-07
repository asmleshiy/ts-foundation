import { faker } from '@faker-js/faker'
import { describe, expect, it } from 'vitest'

import { decodeValue, encodeValue } from '../lib/codec'

const roundTrip = (value: unknown): ReturnType<typeof decodeValue> => decodeValue(encodeValue(value) ?? '')

const circularObject = (): object => {
  const circular: Record<string, unknown> = {}

  circular.self = circular

  return circular
}

describe('codec', () => {

  describe(encodeValue.name, () => {

    it.each([
      ['a string', faker.lorem.word()],
      ['a number', faker.number.float()],
      ['a boolean', true],
      ['null', null],
      ['undefined', undefined],
      ['an array', [1, 'a', null]],
      ['an object', { id: faker.string.uuid(), tags: ['a'] }],
    ])('should round-trip %s', (_, value) => {
      // When:
      const sut = roundTrip(value)

      // Then:
      expect(sut).toEqual({ value })
    })

    it('should turn a Date into its ISO string', () => {
      // Given:
      const date = faker.date.recent()

      // When:
      const sut = roundTrip(date)

      // Then:
      expect(sut).toEqual({ value: date.toISOString() })
    })

    it.each([
      ['a bigint', 1n],
      ['a circular object', circularObject()],
    ])('should NOT encode %s', (_, value) => {
      expect(encodeValue(value)).toBeUndefined()
    })

  })

  describe(decodeValue.name, () => {

    it('should tell a stored undefined from a miss', () => {
      expect(roundTrip(undefined)).toEqual({ value: undefined })
    })

    it.each(['not json', '42', '"text"', '[1]', 'null'])('should return undefined for %j', text => {
      expect(decodeValue(text)).toBeUndefined()
    })

  })

})
