import { faker } from '@faker-js/faker'
import {
  describe,
  expect,
  expectTypeOf,
  it,
} from 'vitest'

import { fromJson, toJson } from '..'

type Circular = { id: string, self?: Circular }

const circular = (): Circular => {
  const value: Circular = { id: faker.string.uuid() }

  value.self = value

  return value
}

describe(fromJson.name, () => {

  describe('when the value is valid JSON', () => {

    it('should parse an object', () => {
      // Given: a serialized object
      const data = { name: faker.person.firstName() }

      // When: it is parsed
      const result = fromJson(JSON.stringify(data))

      // Then: the original shape is restored
      expect(result).toEqual(data)
    })

    it.each([
      ['1', 1],
      ['"text"', 'text'],
      ['true', true],
      ['null', null],
    ])('should parse the primitive %s', (value, expected) => {
      expect(fromJson(value)).toBe(expected)
    })

    it('should pass the parsed value through the factory', () => {
      // Given: a factory wrapping the entry
      const data = { name: faker.person.firstName() }
      const factory = (entry: typeof data) => ({ wrapped: entry })

      // When: it is parsed with the factory
      const result = fromJson(JSON.stringify(data), factory)

      // Then: the factory output is returned
      expect(result).toEqual({ wrapped: data })
    })

    it('should fall back to the parsed value when the factory returns nothing', () => {
      // Given: a factory that returns undefined
      const data = { name: faker.person.firstName() }

      // When: it is parsed with that factory
      const result = fromJson(JSON.stringify(data), () => undefined)

      // Then: the parsed value is returned
      expect(result).toEqual(data)
    })

  })

  describe('when the value is not valid JSON', () => {

    it('should return undefined', () => {
      // Then:
      expect(fromJson(`{${ faker.string.alpha() }`)).toBeUndefined()
    })

  })

  describe('result type', () => {

    it('should be unknown without a type argument', () => {
      expectTypeOf(fromJson('1')).toEqualTypeOf<unknown>()
    })

    it('should follow the factory', () => {
      expectTypeOf(fromJson('{}', () => ({ id: 1 }))).toEqualTypeOf<{ id: number } | undefined>()
    })

  })

})

describe(toJson.name, () => {

  it('should serialize an object', () => {
    // Given: a plain object
    const data = { id: faker.number.int() }

    // Then: it is serialized as JSON
    expect(toJson(data)).toBe(JSON.stringify(data))
  })

  it('should return undefined for a circular object', () => {
    // Then:
    expect(toJson(circular())).toBeUndefined()
  })

  it('should return undefined for a BigInt field', () => {
    // Then:
    expect(toJson({ n: BigInt(faker.number.int()) })).toBeUndefined()
  })

})
