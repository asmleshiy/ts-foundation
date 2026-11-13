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
} from '..'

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

describe('own fields only', () => {

  it('should keep a field named like an inherited member in difference', () => {
    // Given: a field that shares its name with Object.prototype.toString
    const value = faker.string.uuid()

    // Then: the field is treated as own data, not as present in the other object
    expect(difference({ toString: value }, {})).toEqual({ toString: value })
  })

  it('should keep the own value of such a field in merge', () => {
    // Given:
    const value = faker.string.uuid()

    // Then:
    expect(merge({ toString: value }, {})).toEqual({ toString: value })
  })

  it('should NOT map a field through an inherited schema member in switchSchema', () => {
    // Given: data with a `constructor` field and a schema that does not map it
    const id = faker.string.uuid()

    // Then: only the mapped field is renamed
    expect(Object.keys(switchSchema({ constructor: faker.string.uuid(), id }, { id: 'user_id' } as const))).toEqual(['user_id'])
  })

  it.each(['toString', '__proto__', 'constructor'])('should group under the key %s', key => {
    // Given:
    const entry = { id: faker.number.int() }

    // When:
    const result = groupBy([entry], () => key)

    // Then:
    expect(Object.getOwnPropertyDescriptor(result, key)?.value).toEqual([entry])
  })

})

describe('merge: function-valued winners', () => {

  it('should drop a field whose winning value is a function', () => {
    // Given: b overrides a data field with a function
    const result = merge({ id: faker.number.int(), x: faker.number.int() }, { x: () => faker.number.int() })

    // Then: the field is gone, like in the Projections.Merge type
    expect(Object.keys(result)).toEqual(['id'])
  })

})

describe('projection: arrays and built-ins', () => {

  it('should project array items', () => {
    // Given: an array of items with a method
    const id = faker.number.int()

    // When:
    const result = projection({ list: [{ id, save: () => id }] })

    // Then:
    expect(result.list).toEqual([{ id }])
    expect(Object.hasOwn(result.list[0] ?? {}, 'save')).toBe(false)
  })

  it('should NOT share arrays or objects with the input', () => {
    // Given:
    const data = { list: [{ id: faker.number.int() }], nested: { id: faker.number.int() } }

    // When:
    const result = projection(data)

    // Then:
    expect(result.list).not.toBe(data.list)
    expect(result.list[0]).not.toBe(data.list[0])
    expect(result.nested).not.toBe(data.nested)
  })

  it('should keep built-ins as they are', () => {
    // Given:
    const data = {
      bytes: new Uint8Array([faker.number.int({ max: 255 })]),
      created: faker.date.past(),
      tags: new Map([[faker.string.alpha(), faker.number.int()]]),
    }

    // When:
    const result = projection(data)

    // Then:
    expect(result.created).toBe(data.created)
    expect(result.tags).toBe(data.tags)
    expect(result.bytes).toBe(data.bytes)
  })

})

describe('immutable: arrays and built-ins', () => {

  it('should keep arrays as frozen arrays', () => {
    // Given:
    const list = [faker.number.int(), faker.number.int()]

    // When:
    const result = immutable({ list })

    // Then:
    expect(Array.isArray(result.list)).toBe(true)
    expect(result.list).toEqual(list)
    expect(Object.isFrozen(result.list)).toBe(true)
  })

  it('should keep built-ins as they are, unfrozen', () => {
    // Given:
    const created = faker.date.past()

    // When:
    const result = immutable({ created })

    // Then:
    expect(result.created).toBe(created)
    expect(Object.isFrozen(result.created)).toBe(false)
  })

  it('should NOT freeze the input', () => {
    // Given:
    const data = { nested: { id: faker.number.int() } }

    // When:
    immutable(data)

    // Then:
    expect(Object.isFrozen(data.nested)).toBe(false)
  })

})

describe('flipSchema: frozen result', () => {

  it('should freeze the flipped schema', () => {
    expect(Object.isFrozen(flipSchema({ userId: 'user_id' } as const))).toBe(true)
  })

})

describe('data fields only', () => {

  const KEY = Symbol('key')

  class Account {

    #token = faker.string.uuid()
    private hash = faker.string.alphanumeric()
    id = faker.number.int()
    onSave = (): string => this.#token + this.hash;
    [KEY] = faker.string.alpha()

    save (): number {
      return this.id
    }

  }

  it('should keep own data fields and drop methods, function properties and symbol keys', () => {
    expect(Object.keys(projection(new Account())).sort()).toEqual(['hash', 'id'])
  })

  it('should copy TypeScript private fields, which are ordinary properties at runtime', () => {
    expect(Object.hasOwn(projection(new Account()), 'hash')).toBe(true)
  })

})

describe('lens: explicit data type', () => {

  it('should accept a lens over a subset of fields', () => {
    // Given: data typed explicitly
    type Data = { id: string, name: string, secret: string }
    const data: Data = { id: faker.string.uuid(), name: faker.person.firstName(), secret: faker.string.alpha() }

    // When: the lens names one field
    const result = lens<Data>(data, { id: undefined })

    // Then:
    expect(result).toEqual({ id: data.id })
  })

})
