import { TypeFailure } from '@ts-foundation/core/exceptions'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { Field, Schema } from '..'

const AT = '2026-01-02T03:04:05.000Z'
const LATER = '2026-02-03T04:05:06.000Z'

class Address {

  @Field.String()
  city: string

  @Field.Date({ optional: true })
  since?: Date

}

class Order {

  @Field.String({ alias: 'order-id' })
  id: string

  @Field.Int()
  count: number

  @Field.Date()
  created_at: Date

  @Field.Object({ of: Address })
  address: Address

  @Field.Array({ of: Field.Date() })
  dates: Date[]

  @Field.Array({ of: Address })
  stops: Address[]

  @Field.Record({ of: Field.Date() })
  deadlines: Record<string, Date>

  @Field.Json({ of: Field.Record({ of: Field.Date() }) })
  json: Record<string, Date>

  @Field.String({ nullable: true })
  note: string | null

  @Field.String({ optional: true })
  comment?: string

  @Field.Allow()
  extra: unknown

  @Field.Json({
    nullable: true,
    of: Address,
  })
  profile: Address | null

  @Field.Schema({ schema: z.string().transform(text => text.length) })
  size: number

}

const input = {
  address: {
    city: 'Kyiv',
    since: AT,
  },
  count: '3',
  created_at: AT,
  dates: [AT, LATER],
  deadlines: { first: AT },
  extra: { any: [1] },
  json: `{"due":"${ AT }"}`,
  note: null,
  'order-id': 'o-1',
  profile: null,
  size: 'four',
  stops: [{ city: 'Lviv' }],
}

describe('Schema.encode', () => {

  describe('happy path', () => {

    describe('when an instance is encoded', () => {

      it('should turn it into plain JSON', () => {
        // Given:
        const order = Schema.parse({
          of: Order,
          value: input,
        })

        // When:
        const result = Schema.encode({ value: order })

        // Then:
        expect(result).toStrictEqual({
          address: {
            city: 'Kyiv',
            since: AT,
          },
          count: 3,
          created_at: AT,
          dates: [AT, LATER],
          deadlines: { first: AT },
          extra: { any: [1] },
          json: `{"due":"${ AT }"}`,
          note: null,
          'order-id': 'o-1',
          profile: null,
          size: 4,
          stops: [{ city: 'Lviv' }],
        })
      })

      it('should give back what parses to the same instance', () => {
        // Given:
        const order = Schema.parse({
          of: Order,
          value: input,
        })

        // When:
        const result = Schema.parse({
          of: Order,
          value: {
            ...Schema.encode({ value: order }),
            size: 'four',
          },
        })

        // Then:
        expect(result).toEqual(order)
      })

    })

    describe('when the value is a plain object', () => {

      it('should encode it as the class of names', () => {
        expect(Schema.encode({
          of: Address,
          value: {
            city: 'Kyiv',
            since: new Date(AT),
          },
        })).toStrictEqual({
          city: 'Kyiv',
          since: AT,
        })
      })

    })

  })

  describe('edge cases', () => {

    describe('when the instance holds more than its class declares', () => {

      it('should leave the rest and undefined fields out', () => {
        expect(Schema.encode({
          of: Address,
          value: Object.assign(new Address(), {
            city: 'Kyiv',
            other: 1,
            since: undefined,
          }),
        })).toStrictEqual({ city: 'Kyiv' })
      })

    })

    describe('when a field holds a value of another type', () => {

      it('should keep it as it is', () => {
        expect(Reflect.apply(Schema.encode, undefined, [{
          of: Order,
          value: {
            address: 'Kyiv',
            created_at: AT,
            dates: 'none',
            deadlines: [],
          },
        }])).toStrictEqual({
          address: 'Kyiv',
          created_at: AT,
          dates: 'none',
          deadlines: [],
        })
      })

    })

    describe('when a record holds a __proto__ key', () => {

      it('should keep it as a key of its own', () => {
        // Given:
        const order = Schema.parse({
          of: Schema.Pick({
            keys: ['deadlines'],
            of: Order,
          }),
          value: { deadlines: JSON.parse(`{"__proto__":"${ AT }"}`) },
        })

        // When:
        const result = Schema.encode({ value: order })

        // Then:
        expect(Object.keys(result.deadlines as object)).toEqual(['__proto__'])
      })

    })

  })

  describe('error paths', () => {

    it.each<[string, () => unknown]>([
      ['a value that is not an object', () => Reflect.apply(Schema.encode, undefined, [{
        of: Address,
        value: 'x',
      }])],
      ['a plain object without of', () => Schema.encode({ value: { city: 'Kyiv' } })],
      ['an of that is no class', () => Reflect.apply(Schema.encode, undefined, [{
        of: Field.String(),
        value: {},
      }])],
    ])('should throw TypeFailure for %s', (_case, call) => {
      expect(call).toThrow(TypeFailure)
    })

  })

})
