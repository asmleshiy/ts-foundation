import { TypeFailure, ValidationFailure } from '@ts-foundation/core/exceptions'
import { describe, expect, it } from 'vitest'

import { Field, Schema } from '..'
import { UUID } from '../lib/checks'

class Address {

  @Field.String()
  city: string

}

class Base {

  @Field.Uuid()
  id: string

}

class User extends Base {

  @Field.String({
    alias: 'full-name',
    optional: true,
  })
  name?: string

  @Field.Object({ of: Address })
  address: Address

}

describe('Schema.describe', () => {

  it('should list the fields in order with their kind, options and class', () => {
    expect(Schema.describe({ of: User })).toEqual([
      expect.objectContaining({
        key: 'id',
        kind: 'Field.Uuid',
        options: {},
      }),
      expect.objectContaining({
        key: 'name',
        kind: 'Field.String',
        options: {
          alias: 'full-name',
          optional: true,
        },
      }),
      expect.objectContaining({
        key: 'address',
        kind: 'Field.Object',
        of: Address,
        options: { of: Address },
      }),
    ])
  })

  it('should give the JSON Schema of each field, nested classes inlined', () => {
    expect(Schema.describe({ of: User }).map(({ json }) => json)).toStrictEqual([
      {
        format: 'uuid',
        pattern: UUID.source,
        type: 'string',
      },
      { type: 'string' },
      {
        properties: { city: { type: 'string' } },
        required: ['city'],
        type: 'object',
      },
    ])
  })

  it('should inline a class held by two fields in both', () => {
    // Given:
    class Route {

      @Field.Object({ of: Address })
      from: Address

      @Field.Object({ of: Address })
      to: Address

    }

    // When:
    const [from, to] = Schema.describe({ of: Route })

    // Then:
    expect(to?.json).toStrictEqual(from?.json)
    expect(to?.json).toHaveProperty('properties')
  })

  it('should write a class inside itself as any value', () => {
    // Given:
    class Tree {

      @Field.Array({ of: Tree })
      children: Tree[]

    }

    // When:
    const [children] = Schema.describe({ of: Tree })

    // Then:
    expect(children?.json).toStrictEqual({
      items: {
        properties: { children: { items: {}, type: 'array' } },
        required: ['children'],
        type: 'object',
      },
      type: 'array',
    })
  })

  it('should give a serializer that checks and encodes a value of the field', () => {
    // Given:
    class Event {

      @Field.Date()
      at: Date

    }

    const [at] = Schema.describe({ of: Event })

    // When:
    const decoded = at?.serializer.decode('2026-01-02')

    // Then:
    expect(decoded).toEqual(new Date('2026-01-02T00:00:00Z'))
    expect(at?.serializer.encode(decoded)).toBe('2026-01-02T00:00:00.000Z')
    expect(() => at?.serializer.decode('soon')).toThrow(ValidationFailure)
  })

  it('should keep the kinds in a mapped class', () => {
    expect(Schema.describe({ of: Schema.Partial({ of: Address }) })).toEqual([expect.objectContaining({
      key: 'city',
      kind: 'Field.String',
      options: { optional: true },
    })])
  })

  it('should throw TypeFailure for an of that is no class', () => {
    expect(() => Reflect.apply(Schema.describe, undefined, [{ of: Field.String() }])).toThrow(TypeFailure)
  })

})
