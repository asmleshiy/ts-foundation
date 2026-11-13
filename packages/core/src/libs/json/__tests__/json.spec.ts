import { faker } from '@faker-js/faker'
import { describe, expect, it } from 'vitest'

import {
  deepCopy,
  fromJson,
  toJson,
} from '..'

type Circular = { self?: Circular }

const circular = (): Circular => {
  const value: Circular = {}

  value.self = value

  return value
}

describe(fromJson.name, () => {

  describe('when the value is valid JSON', () => {

    it('should parse it', () => {
      // Given: a serialized object
      const data = { name: faker.person.firstName() }

      // When: it is parsed
      const result = fromJson(JSON.stringify(data))

      // Then: the original shape is restored
      expect(result).toEqual(data)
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

  })

  describe('when the value is not valid JSON', () => {

    it('should return undefined', () => {
      // Then:
      expect(fromJson(`{${ faker.string.alpha() }`)).toBeUndefined()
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

})

describe(deepCopy.name, () => {

  it('should return an equal object with new nested references', () => {
    // Given: a nested object
    const data = { nested: { id: faker.number.int() } }

    // When: it is copied
    const result = deepCopy(data)

    // Then: the copy is equal but does not share references
    expect(result).toEqual(data)
    expect(result?.nested).not.toBe(data.nested)
  })

  it('should return undefined for a circular object', () => {
    // Then:
    expect(deepCopy(circular())).toBeUndefined()
  })

})
