import { faker } from '@faker-js/faker'
import { TypeFailure } from '@ts-foundation/core/exceptions'
import { type } from 'arktype'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import {
  Field,
  FieldDecorator,
  Schema,
  StandardSchema,
} from '..'

import { holderOf, parsed } from './holder'

enum Role {
  Admin = 'admin',
  User = 'user'
}

enum Level {
  Low = 1,
  High = 2
}

class Address {

  @Field.String()
  city: string

  @Field.String({ optional: true })
  zip?: string

}

const standardOf = (validate: StandardSchema['~standard']['validate']): StandardSchema => ({
  '~standard': {
    validate,
    vendor: 'test',
    version: 1,
  },
})

describe('the composite fields', () => {

  describe('Field.Enum', () => {

    it.each<[string, FieldDecorator<any>, unknown, unknown]>([
      ['a string enum', Field.Enum({ of: Role }), 'admin', 'admin'],
      ['a numeric enum', Field.Enum({ of: Level }), 2, 2],
      ['a numeric enum from text', Field.Enum({ of: Level }), '1', 1],
      ['an array of values', Field.Enum({ of: ['a', 'b'] }), 'b', 'b'],
      ['an array holding text digits', Field.Enum({ of: ['1', 1] }), '1', '1'],
    ])('should take a value of %s', (_case, field, given, value) => {
      expect(parsed(field, given)).toEqual({
        success: true,
        value: { value },
      })
    })

    it.each<[string, FieldDecorator<any>, unknown, string]>([
      ['a string enum', Field.Enum({ of: Role }), 'other', 'Invalid option: expected one of "admin"|"user"'],
      ['a numeric enum, by its key', Field.Enum({ of: Level }), 'Low', 'Invalid option: expected one of 1|2'],
      ['an array of values', Field.Enum({ of: ['a', 'b'] }), 'c', 'Invalid option: expected one of "a"|"b"'],
    ])('should report a value out of %s', (_case, field, given, message) => {
      expect(parsed(field, given)).toEqual({
        issues: [{
          code: 'invalid_value',
          message,
          path: 'value',
        }],
        success: false,
      })
    })

    it('should throw TypeFailure without values', () => {
      expect(() => Reflect.apply(Field.Enum, undefined, [{ of: 'admin' }])).toThrow(TypeFailure)
    })

  })

  describe('Field.Object', () => {

    it('should check the value as an instance of the class', () => {
      // When:
      const result = parsed(Field.Object({ of: Address }), { city: 'Kyiv' })

      // Then:
      expect(result).toEqual({
        success: true,
        value: { value: { city: 'Kyiv' } },
      })
      expect(result.success && result.value.value).toBeInstanceOf(Address)
    })

    it.each<[string, unknown, string, string]>([
      ['a nested issue', { city: 42 }, 'value.city', 'invalid_type'],
      ['a value that is not an object', 'Kyiv', 'value', 'invalid_type'],
    ])('should report %s under its path', (_case, given, path, code) => {
      expect(parsed(Field.Object({ of: Address }), given)).toEqual({
        issues: [expect.objectContaining({
          code,
          path,
        })],
        success: false,
      })
    })

    it.each<[string, unknown]>([
      ['a field', Field.String()],
      ['an ArkType type, a Standard Schema that is a function', type({ city: 'string' })],
    ])('should throw TypeFailure for %s as of', (_case, of) => {
      expect(() => Reflect.apply(Field.Object, undefined, [{ of }])).toThrow(TypeFailure)
    })

  })

  describe('Field.Array', () => {

    it.each<[string, FieldDecorator<any>, unknown[], unknown[]]>([
      ['fields, each converted', Field.Array({ of: Field.Int() }), ['1', 2], [1, 2]],
      ['an element option', Field.Array({ of: Field.Int({ fallback: 0 }) }), ['x', 3], [0, 3]],
      ['unique primitives', Field.Array({
        of: Field.Int(),
        unique: true,
      }), [1, 2], [1, 2]],
      ['unique dates', Field.Array({
        of: Field.Date(),
        unique: true,
      }), ['2026-01-01', '2026-01-02'], [new Date('2026-01-01T00:00:00Z'), new Date('2026-01-02T00:00:00Z')]],
      ['a length in bounds', Field.Array({
        max: 2,
        min: 2,
        of: Field.Int(),
      }), [1, 2], [1, 2]],
    ])('should check %s', (_case, field, given, value) => {
      expect(parsed(field, given)).toEqual({
        success: true,
        value: { value },
      })
    })

    it('should check class elements as instances', () => {
      // When:
      const result = parsed(Field.Array({ of: Address }), [{ city: 'Lviv' }])

      // Then:
      expect(result.success && (result.value.value as unknown[])[0]).toBeInstanceOf(Address)
    })

    it.each<[string, FieldDecorator<any>, unknown, string, string]>([
      ['an element by its index', Field.Array({ of: Field.Int() }), [1, 'x'], 'value[1]', 'invalid_type'],
      ['a nested element field', Field.Array({ of: Address }), [{ city: 1 }], 'value[0].city', 'invalid_type'],
      ['a value that is not an array', Field.Array({ of: Field.Int() }), 'x', 'value', 'invalid_type'],
      ['too few items', Field.Array({
        min: 2,
        of: Field.Int(),
      }), [1], 'value', 'too_small'],
      ['too many items', Field.Array({
        max: 1,
        of: Field.Int(),
      }), [1, 2], 'value', 'too_big'],
      ['repeated primitives', Field.Array({
        of: Field.Int(),
        unique: true,
      }), [1, '1'], 'value', 'not_unique'],
      ['repeated objects', Field.Array({
        of: Address,
        unique: true,
      }), [{ city: 'a' }, { city: 'a' }], 'value', 'not_unique'],
      ['repeated dates', Field.Array({
        of: Field.Date(),
        unique: true,
      }), ['2026-01-01', 1_767_225_600_000], 'value', 'not_unique'],
    ])('should report %s', (_case, field, given, path, code) => {
      expect(parsed(field, given)).toEqual({
        issues: [expect.objectContaining({
          code,
          path,
        })],
        success: false,
      })
    })

    it.each<[string, unknown]>([
      ['a string', 'int'],
      ['an ArkType type, a Standard Schema that is a function', type('number')],
    ])('should throw TypeFailure for an of that is no field or class: %s', (_case, of) => {
      expect(() => Reflect.apply(Field.Array, undefined, [{ of }])).toThrow(TypeFailure)
    })

  })

  describe('Field.Record', () => {

    it.each<[string, FieldDecorator<any>, object, object]>([
      ['values, each converted', Field.Record({ of: Field.Int() }), {
        a: '1',
        b: 2,
      }, {
        a: 1,
        b: 2,
      }],
      ['keys through their field', Field.Record({
        key: Field.String({ case: 'lower' }),
        of: Field.Int(),
      }), { EU: 1 }, { eu: 1 }],
      ['a key count in bounds', Field.Record({
        max: 1,
        min: 1,
        of: Field.Int(),
      }), { a: 1 }, { a: 1 }],
    ])('should check %s', (_case, field, given, value) => {
      expect(parsed(field, given)).toEqual({
        success: true,
        value: { value },
      })
    })

    it('should keep a __proto__ key as a key of its own', () => {
      // When:
      const result = parsed(Field.Json({ of: Field.Record({ of: Field.Int() }) }), '{"__proto__": 1}')

      // Then:
      expect(result.success && Object.keys(result.value.value as object)).toEqual(['__proto__'])
      expect(result.success && Object.getPrototypeOf(result.value.value)).toBe(Object.prototype)
    })

    it.each<[string, FieldDecorator<any>, unknown, string, string]>([
      ['a value by its key', Field.Record({ of: Field.Int() }), { b: 'x' }, 'value.b', 'invalid_type'],
      ['a key its field rejects', Field.Record({
        key: Field.Enum({ of: Role }),
        of: Field.Int(),
      }), { owner: 1 }, 'value.owner', 'invalid_value'],
      ['a value that is not an object', Field.Record({ of: Field.Int() }), [1], 'value', 'invalid_type'],
      ['too few keys', Field.Record({
        min: 2,
        of: Field.Int(),
      }), { a: 1 }, 'value', 'too_small'],
      ['too many keys', Field.Record({
        max: 1,
        of: Field.Int(),
      }), {
        a: 1,
        b: 2,
      }, 'value', 'too_big'],
    ])('should report %s', (_case, field, given, path, code) => {
      expect(parsed(field, given)).toEqual({
        issues: [expect.objectContaining({
          code,
          path,
        })],
        success: false,
      })
    })

  })

  describe('Field.Json', () => {

    it.each<[string, FieldDecorator<any>, unknown, unknown]>([
      ['JSON text', Field.Json({ of: Address }), '{"city":"Odesa"}', { city: 'Odesa' }],
      ['a value already parsed', Field.Json({ of: Address }), { city: 'Odesa' }, { city: 'Odesa' }],
      ['a composed shape', Field.Json({ of: Field.Record({ of: Address }) }), '{"home":{"city":"Odesa"}}', { home: { city: 'Odesa' } }],
    ])('should check %s', (_case, field, given, value) => {
      expect(parsed(field, given)).toEqual({
        success: true,
        value: { value },
      })
    })

    it.each<[string, unknown, string, string]>([
      ['invalid JSON', '{city', 'value', 'invalid_format'],
      ['a nested issue', '{"city":1}', 'value.city', 'invalid_type'],
    ])('should report %s', (_case, given, path, code) => {
      expect(parsed(Field.Json({ of: Address }), given)).toEqual({
        issues: [expect.objectContaining({
          code,
          path,
        })],
        success: false,
      })
    })

  })

  describe('Field.Schema', () => {

    it('should take the value a Standard Schema gives', () => {
      expect(parsed(Field.Schema({ schema: z.string().transform(text => text.length) }), 'four')).toEqual({
        success: true,
        value: { value: 4 },
      })
    })

    it('should take the value an ArkType type gives, a Standard Schema that is a function', () => {
      expect(parsed(Field.Schema({ schema: type('string.numeric.parse') }), '7')).toEqual({
        success: true,
        value: { value: 7 },
      })
    })

    it('should report the issues of an ArkType type with its messages', () => {
      expect(parsed(Field.Schema({ schema: type({ email: 'string.email' }) }), { email: 'x' })).toEqual({
        issues: [{
          code: 'custom',
          message: 'must be an email address',
          path: 'value.email',
        }],
        success: false,
      })
    })

    it.each<[string, StandardSchema, unknown, string]>([
      ['at the field', z.url(), 'not a url', 'value'],
      ['under a key', z.object({ a: z.number() }), { a: 'x' }, 'value.a'],
      ['under an index', z.array(z.number()), [1, 'x'], 'value[1]'],
      ['under keys given as objects', standardOf(() => ({
        issues: [{
          message: 'bad',
          path: [{ key: 'a' }, { key: 0 }],
        }],
      })), {}, 'value.a[0]'],
      ['without a path', standardOf(() => ({ issues: [{ message: 'bad' }] })), {}, 'value'],
    ])('should report its issues %s', (_case, schema, given, path) => {
      expect(parsed(Field.Schema({ schema }), given)).toEqual({
        issues: [{
          code: 'custom',
          message: expect.any(String),
          path,
        }],
        success: false,
      })
    })

    it('should throw TypeFailure for a schema validating asynchronously', () => {
      // Given:
      const schema = standardOf(async () => ({ value: faker.lorem.word() }))

      // When:
      const call = (): unknown => Schema.parse({
        of: holderOf(Field.Schema({ schema })),
        value: { value: 'x' },
      })

      // Then:
      expect(call).toThrow(TypeFailure)
    })

    it('should throw TypeFailure for a schema that is not one', () => {
      expect(() => Reflect.apply(Field.Schema, undefined, [{ schema: {} }])).toThrow(TypeFailure)
    })

    it('should throw TypeFailure naming json_schema for a schema its library cannot document', () => {
      // Given:
      const schema = z.object({ at: z.coerce.date() })

      // When:
      const call = (): unknown => Field.Schema({ schema })

      // Then:
      expect(call).toThrow(TypeFailure)
      expect(call).toThrow(/^Field\.Schema: its library cannot write the schema's JSON Schema \(.*Date.*\); document it with json_schema$/)
      expect(() => call()).toThrow(expect.objectContaining({ cause: expect.any(Error) }))
    })

    it('should take such a schema with json_schema, documented by it', () => {
      // Given:
      const decorator = Field.Schema({
        json_schema: { properties: { at: { format: 'date-time', type: 'string' } }, type: 'object' },
        schema: z.object({ at: z.coerce.date() }),
      })

      // When:
      const result = parsed(decorator, { at: '2026-01-01T00:00:00.000Z' })

      // Then:
      expect(result).toEqual({ success: true, value: { value: { at: new Date('2026-01-01T00:00:00.000Z') } } })
      expect(Schema.json({ of: holderOf(decorator) }).properties).toEqual({
        value: { properties: { at: { format: 'date-time', type: 'string' } }, type: 'object' },
      })
    })

  })

})
