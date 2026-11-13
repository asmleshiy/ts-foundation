import { faker } from '@faker-js/faker'
import {
  describe,
  expect,
  expectTypeOf,
  it,
} from 'vitest'

import {
  deepCopy,
  fromJson,
  Json,
  toJson,
} from '..'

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

describe(deepCopy.name, () => {

  describe('when the value can be cloned', () => {

    it('should return an equal object with new nested references', () => {
      // Given: a nested object
      const data = { nested: { id: faker.number.int() } }

      // When: it is copied
      const result = deepCopy(data)

      // Then: the copy is equal but does not share references
      expect(result).toEqual(data)
      expect(result?.nested).not.toBe(data.nested)
    })

    it('should keep built-ins, BigInt and undefined fields', () => {
      // Given: values a JSON round trip would change or drop
      const data = {
        created: faker.date.past(),
        gone: undefined,
        ids: new Set([faker.number.int()]),
        n: BigInt(faker.number.int()),
        nan: Number.NaN,
        tags: new Map([[faker.string.alpha(), faker.number.int()]]),
      }

      // When: it is copied
      const result = deepCopy(data)

      // Then: every value keeps its type and value
      expect(result).toStrictEqual(data)
      expect(result?.created).toBeInstanceOf(Date)
    })

    it('should copy circular structures', () => {
      // Given: an object that references itself
      const data = circular()

      // When: it is copied
      const result = deepCopy(data)

      // Then: the copy references itself, not the original
      expect(result?.self).toBe(result)
      expect(result?.id).toBe(data.id)
    })

  })

  describe('when the value cannot be cloned', () => {

    it('should return undefined for a function field', () => {
      // Then:
      expect(deepCopy({ fn: () => faker.string.alpha() })).toBeUndefined()
    })

  })

})

describe('Json', () => {

  it('should expose the same JSON helpers', () => {
    // Then:
    expect(Json).toMatchObject({ deepCopy, fromJson, toJson })
  })

})
