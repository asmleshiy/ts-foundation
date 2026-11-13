import { faker } from '@faker-js/faker'
import { describe, expect, it } from 'vitest'

import {
  difference,
  flipSchema,
  groupBy,
  immutable,
  intersection,
  lens,
  merge,
  projection,
  switchSchema,
} from '../..'

describe(difference.name, () => {

  it('should keep the fields present in only one of the objects', () => {
    // Given: two objects sharing one field
    const [a, b, shared] = [faker.string.uuid(), faker.string.uuid(), faker.string.uuid()]

    // Then: the shared field is dropped
    expect(difference({ a, shared }, { b, shared })).toEqual({ a, b })
  })

  it('should drop function fields', () => {
    expect(difference({ fn: () => {} }, {})).toEqual({})
  })

})

describe(intersection.name, () => {

  it('should keep the shared fields with the values of the second object', () => {
    // Given: two objects sharing one field
    const [a, b, first, second] = [faker.string.uuid(), faker.string.uuid(), faker.string.uuid(), faker.string.uuid()]

    // Then: only the shared field remains, taken from the second
    expect(intersection({ a, shared: first }, { b, shared: second })).toEqual({ shared: second })
  })

})

describe(merge.name, () => {

  it('should combine both objects with the second winning on shared fields', () => {
    // Given:
    const [a, b, first, second] = [faker.string.uuid(), faker.string.uuid(), faker.string.uuid(), faker.string.uuid()]

    // Then:
    expect(merge({ a, shared: first }, { b, shared: second })).toEqual({ a, b, shared: second })
  })

})

describe(switchSchema.name, () => {

  it('should rename fields by the schema and drop unmapped ones', () => {
    // Given: a camelCase object and a snake_case schema
    const [userId, extra] = [faker.string.uuid(), faker.string.uuid()]

    // When:
    const result = switchSchema({ extra, userId }, { userId: 'user_id' } as const)

    // Then:
    expect(result).toEqual({ user_id: userId })
  })

})

describe(flipSchema.name, () => {

  it('should swap keys and values', () => {
    expect(flipSchema({ userId: 'user_id' } as const)).toEqual({ user_id: 'userId' })
  })

})

describe(immutable.name, () => {

  it('should deep-freeze the copy and drop functions', () => {
    // Given: a nested object with a method
    const id = faker.string.uuid()

    // When:
    const result = immutable({ fn: () => {}, nested: { id } })

    // Then:
    expect(result).toEqual({ nested: { id } })
    expect(Object.isFrozen(result)).toBe(true)
    expect(Object.isFrozen(result.nested)).toBe(true)
  })

})

describe(projection.name, () => {

  it('should sort keys and drop functions at every level', () => {
    // Given:
    const [a, b] = [faker.string.uuid(), faker.string.uuid()]

    // When:
    const result = projection({ b, fn: () => {}, nested: { fn: () => {}, a }, a })

    // Then:
    expect(Object.keys(result)).toEqual(['a', 'b', 'nested'])
    expect(result.nested).toEqual({ a })
  })

})

describe(lens.name, () => {

  it('should pick the lens fields present in the data', () => {
    // Given: data and a lens over part of it
    type Data = { id: string, name: string, secret: string }
    const data: Data = {
      id: faker.string.uuid(),
      name: faker.person.firstName(),
      secret: faker.string.alphanumeric(),
    }

    // When:
    const result = lens(data, { id: undefined, name: undefined })

    // Then:
    expect(result).toEqual({ id: data.id, name: data.name })
  })

})

describe(groupBy.name, () => {

  it('should group entries by the computed key', () => {
    // Given:
    const entries = [
      { kind: 'a', id: faker.number.int() },
      { kind: 'b', id: faker.number.int() },
      { kind: 'a', id: faker.number.int() },
    ]

    // When:
    const result = groupBy(entries, ({ kind }) => kind)

    // Then:
    expect(result).toEqual({
      a: [entries[0], entries[2]],
      b: [entries[1]],
    })
  })

})
