import { faker } from '@faker-js/faker'
import { describe, expect, it } from 'vitest'

import {
  flipSchema,
  immutable,
  omit,
  pick,
  projection,
  switchSchema,
} from '..'
import { TypeFailure } from '../../exceptions'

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

describe('own fields only', () => {

  it('should NOT map a field through an inherited schema member in switchSchema', () => {
    // Given: data with a `constructor` field and a schema that does not map it
    const id = faker.string.uuid()

    // Then: only the mapped field is renamed
    expect(Object.keys(switchSchema({ constructor: faker.string.uuid(), id }, { id: 'user_id' } as const))).toEqual(['user_id'])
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

describe(pick.name, () => {

  it('should copy the named own fields, functions included', () => {
    // Given:
    const data = {
      id: faker.string.uuid(),
      name: faker.person.firstName(),
      save: (): void => {},
      secret: faker.string.alphanumeric(),
    }

    // When:
    const result = pick(data, ['id', 'save'])

    // Then:
    expect(result).toEqual({ id: data.id, save: data.save })
  })

  it('should skip a key the data lacks and an inherited member', () => {
    // Given: an optional field left out, and a key only the prototype has
    const data: { id: string, name?: string } = { id: faker.string.uuid() }

    // Then:
    expect(Object.keys(pick(data, ['id', 'name']))).toEqual(['id'])
    expect(Object.keys(pick(new Date(), ['toString']))).toEqual([])
  })

  it('should copy a symbol-keyed field', () => {
    // Given:
    const key = Symbol(faker.string.alpha())
    const data = { [key]: faker.string.uuid() }

    // Then:
    expect(pick(data, [key])[key]).toBe(data[key])
  })

  it('should NOT change the data', () => {
    // Given:
    const data = { id: faker.string.uuid(), name: faker.person.firstName() }

    // When:
    const result = pick(data, ['id'])

    // Then:
    expect(result).not.toBe(data)
    expect(data).toEqual({ id: data.id, name: data.name })
  })

})

describe(omit.name, () => {

  it('should copy the own fields but the named ones, functions included', () => {
    // Given:
    const data = {
      id: faker.string.uuid(),
      save: (): void => {},
      secret: faker.string.alphanumeric(),
    }

    // When:
    const result = omit(data, ['secret'])

    // Then:
    expect(result).toEqual({ id: data.id, save: data.save })
  })

  it('should keep a symbol-keyed field it is not told to drop', () => {
    // Given:
    const key = Symbol(faker.string.alpha())
    const data = { id: faker.string.uuid(), [key]: faker.string.uuid() }

    // Then:
    expect(omit(data, ['id'])[key]).toBe(data[key])
  })

  it('should keep values by reference and NOT change the data', () => {
    // Given:
    const data = { nested: { id: faker.string.uuid() }, secret: faker.string.alpha() }

    // When:
    const result = omit(data, ['secret'])

    // Then:
    expect(result.nested).toBe(data.nested)
    expect(Object.keys(data)).toEqual(['nested', 'secret'])
  })

})

describe('circular data', () => {

  type Node = { id: number, items: Node[], parent?: Node }

  const cyclic = (): Node => {
    const node: Node = { id: faker.number.int(), items: [] }

    node.parent = node

    return node
  }

  const throughArray = (): Node => {
    const node: Node = { id: faker.number.int(), items: [] }

    node.items.push(node)

    return node
  }

  it.each([
    ['an object field', cyclic],
    ['an array item', throughArray],
  ])('should throw TypeFailure in projection for a cycle through %s', (_, build) => {
    expect(() => projection(build())).toThrow(TypeFailure)
  })

  it.each([
    ['an object field', cyclic],
    ['an array item', throughArray],
  ])('should throw TypeFailure in immutable for a cycle through %s', (_, build) => {
    expect(() => immutable(build())).toThrow(TypeFailure)
  })

  it('should copy an object reached at two places that do not contain each other', () => {
    // Given: one object under two fields
    const shared = { id: faker.number.int() }

    // When:
    const result = projection({ a: shared, b: shared, list: [shared, shared] })

    // Then:
    expect(result).toEqual({ a: shared, b: shared, list: [shared, shared] })
    expect(result.a).not.toBe(result.b)
  })

  it('should freeze an object reached at two places in immutable', () => {
    // Given:
    const shared = { id: faker.number.int() }

    // When:
    const result = immutable({ a: shared, b: shared })

    // Then:
    expect(result).toEqual({ a: shared, b: shared })
    expect(Object.isFrozen(result.b)).toBe(true)
  })

})
