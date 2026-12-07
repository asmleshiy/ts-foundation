import { TypeFailure, ValidationFailure } from '@ts-foundation/core/exceptions'
import { type } from 'arktype'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { Field, Schema } from '..'

class Address {

  @Field.String() city: string

}

class User {

  @Field.String({ alias: 'full-name' }) name: string

  @Field.Object({ of: Address }) address: Address

}

describe('Schema.parse', () => {

  describe('when strict is true', () => {

    it('should report every key no class reads, nested ones included', () => {
      expect(Schema.safeParse({
        of: User,
        strict: true,
        value: {
          address: {
            city: 'Kyiv',
            zip: '01001',
          },
          extra: 1,
          'full-name': 'Ann',
        },
      })).toEqual({
        issues: [
          {
            code: 'unrecognized_keys',
            message: 'Unrecognized key: "zip"',
            path: 'address.zip',
          },
          {
            code: 'unrecognized_keys',
            message: 'Unrecognized key: "extra"',
            path: 'extra',
          },
        ],
        success: false,
      })
    })

    it('should reach the classes an Array holds', () => {
      // Given:
      class Route {

        @Field.Array({ of: Address }) stops: Address[]

      }

      // When:
      const result = Schema.safeParse({
        of: Route,
        strict: true,
        value: {
          stops: [{
            city: 'Kyiv',
            zip: '01001',
          }],
        },
      })

      // Then:
      expect(result).toEqual({
        issues: [expect.objectContaining({ path: 'stops[0].zip' })],
        success: false,
      })
    })

    it('should take an input of read keys only', () => {
      expect(Schema.safeParse({
        of: User,
        strict: true,
        value: {
          address: { city: 'Kyiv' },
          'full-name': 'Ann',
        },
      }).success).toBe(true)
    })

  })

  describe('when strict is left out', () => {

    it('should leave out the keys no class reads', () => {
      expect(Schema.parse({
        of: User,
        value: {
          address: {
            city: 'Kyiv',
            zip: '01001',
          },
          'full-name': 'Ann',
        },
      })).toEqual({
        address: { city: 'Kyiv' },
        name: 'Ann',
      })
    })

  })

  describe('when of is a Standard Schema', () => {

    it('should return the value it gives', () => {
      expect(Schema.parse({
        of: z.object({ n: z.coerce.number() }),
        value: { n: '5' },
      })).toEqual({ n: 5 })
    })

    it('should throw ValidationFailure', () => {
      expect(() => Schema.parse({
        of: z.string(),
        value: 5,
      })).toThrow(ValidationFailure)
    })

    it('should throw its issues in the failure args', () => {
      expect(() => Schema.parse({
        of: z.string(),
        value: 5,
      })).toThrow(expect.objectContaining({
        args: {
          issues: [expect.objectContaining({
            code: 'custom',
            path: '',
          })],
        },
        message: 'The value is invalid',
      }))
    })

  })

  describe('when of is an ArkType type, a Standard Schema that is a function', () => {

    it('should return the value it gives', () => {
      expect(Schema.parse({
        of: type({ n: 'string.numeric.parse' }),
        value: { n: '5' },
      })).toEqual({ n: 5 })
    })

    it('should throw ValidationFailure with its issues', () => {
      expect(() => Schema.parse({
        of: type({ name: 'string' }),
        value: { name: 1 },
      })).toThrow(expect.objectContaining({
        args: {
          issues: [{
            code: 'custom',
            message: 'must be a string',
            path: 'name',
          }],
        },
        message: 'The value is invalid',
      }))
    })

  })

  describe('when of is neither a class nor a schema', () => {

    it.each<[string, unknown]>([
      ['a field', Field.String()],
      ['a number', 42],
      ['null', null],
    ])('should throw TypeFailure for %s', (_case, of) => {
      expect(() => Reflect.apply(Schema.parse, undefined, [{
        of,
        value: {},
      }])).toThrow(TypeFailure)
    })

  })

})
