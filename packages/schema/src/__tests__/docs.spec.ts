import { TypeFailure } from '@ts-foundation/core/exceptions'
import { type } from 'arktype'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import {
  Field,
  FieldDecorator,
  JsonSchema,
  Schema,
  StandardSchema,
} from '..'
import { EMAIL, UUID } from '../lib/checks'

/**
 * @description A JSON Schema as a converter types it, an interface without an index signature.
 */
interface ConvertedSchema {
  format: string
  type: 'string'
}

const converted: ConvertedSchema = {
  format: 'slug',
  type: 'string',
}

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

}

/**
 * @description The JSON Schema `Schema.json` gives for a class holding `field` as `value`.
 */
const documented = (field: FieldDecorator<any>): JsonSchema => {
  class FieldHolder {

    value?: unknown

  }

  field(FieldHolder.prototype, 'value')

  const { properties } = Schema.json({ of: FieldHolder }) as { properties: Record<string, JsonSchema> }

  return properties.value as JsonSchema
}

const standardOf = (extra: object): StandardSchema => ({
  '~standard': {
    validate: value => ({ value }),
    vendor: 'test',
    version: 1,
    ...extra,
  },
})

describe('Schema.json', () => {

  describe('happy path', () => {

    describe('when a field is documented', () => {

      it.each<[string, FieldDecorator<any>, JsonSchema]>([
        ['String', Field.String({
          max: 9,
          min: 2,
          pattern: /^a/,
        }), {
          maxLength: 9,
          minLength: 2,
          pattern: '^a',
          type: 'string',
        }],
        ['Email', Field.Email(), {
          format: 'email',
          pattern: EMAIL.source,
          type: 'string',
        }],
        ['Email with a pattern of its own', Field.Email({ pattern: /^a/ }), {
          allOf: [{ pattern: EMAIL.source }],
          format: 'email',
          pattern: '^a',
          type: 'string',
        }],
        ['Uuid', Field.Uuid(), {
          format: 'uuid',
          pattern: UUID.source,
          type: 'string',
        }],
        ['Url', Field.Url(), {
          format: 'uri',
          pattern: '^(?:[Hh][Tt][Tt][Pp]|[Hh][Tt][Tt][Pp][Ss]):',
          type: 'string',
        }],
        ['Url with protocols', Field.Url({ protocols: ['mailto:', 'svn+ssh:'] }), {
          format: 'uri',
          pattern: '^(?:[Mm][Aa][Ii][Ll][Tt][Oo]|[Ss][Vv][Nn]\\+[Ss][Ss][Hh]):',
          type: 'string',
        }],
        ['Int', Field.Int({
          max: 9,
          min: 1,
          multiple_of: 3,
        }), {
          maximum: 9,
          minimum: 1,
          multipleOf: 3,
          type: 'integer',
        }],
        ['Float', Field.Float({ min: 0.5 }), {
          minimum: 0.5,
          type: 'number',
        }],
        ['Boolean', Field.Boolean(), { type: 'boolean' }],
        ['Date', Field.Date(), {
          format: 'date-time',
          type: 'string',
        }],
        ['a string Enum', Field.Enum({ of: Role }), {
          enum: ['admin', 'user'],
          type: 'string',
        }],
        ['a numeric Enum', Field.Enum({ of: Level }), {
          enum: [1, 2],
          type: 'number',
        }],
        ['a mixed Enum', Field.Enum({ of: ['a', 1] }), { enum: ['a', 1] }],
        ['Array', Field.Array({
          max: 3,
          min: 1,
          of: Field.Int(),
          unique: true,
        }), {
          items: { type: 'integer' },
          maxItems: 3,
          minItems: 1,
          type: 'array',
          uniqueItems: true,
        }],
        ['Record', Field.Record({
          key: Field.Enum({ of: Role }),
          max: 2,
          min: 1,
          of: Field.Boolean(),
        }), {
          additionalProperties: { type: 'boolean' },
          maxProperties: 2,
          minProperties: 1,
          propertyNames: {
            enum: ['admin', 'user'],
            type: 'string',
          },
          type: 'object',
        }],
        ['Json', Field.Json({ of: Field.Array({ of: Field.Int() }) }), {
          contentMediaType: 'application/json',
          contentSchema: {
            items: { type: 'integer' },
            type: 'array',
          },
          type: 'string',
        }],
        ['Allow', Field.Allow(), {}],
        ['Schema with json_schema', Field.Schema({
          json_schema: {
            format: 'slug',
            type: 'string',
          },
          schema: z.string(),
        }), {
          format: 'slug',
          type: 'string',
        }],
        ['an Array without unique', Field.Array({
          of: Field.Int(),
          unique: false,
        }), {
          items: { type: 'integer' },
          type: 'array',
        }],
        ['Schema of a library giving JSON Schema', Field.Schema({ schema: z.url() }), {
          format: 'uri',
          type: 'string',
        }],
        ['Schema with json_schema of a converter\'s interface', Field.Schema({
          json_schema: converted,
          schema: z.string(),
        }), {
          format: 'slug',
          type: 'string',
        }],
        ['Schema with json_schema declaring its own draft', Field.Schema({
          json_schema: {
            $schema: 'http://json-schema.org/draft-07/schema#',
            minLength: 5,
            type: 'string',
          },
          schema: z.string(),
        }), {
          minLength: 5,
          type: 'string',
        }],
        ['Schema of an ArkType type', Field.Schema({ schema: type({ n: 'number.integer >= 0' }) }), {
          properties: {
            n: {
              minimum: 0,
              type: 'integer',
            },
          },
          required: ['n'],
          type: 'object',
        }],
        ['Schema of a library giving none', Field.Schema({ schema: standardOf({}) }), {}],
        ['Schema of a library without an input schema', Field.Schema({ schema: standardOf({ jsonSchema: {} }) }), {}],
      ])('should document %s', (_case, field, schema) => {
        expect(documented(field)).toStrictEqual(schema)
      })

    })

    describe('when a field has docs options', () => {

      it.each<[string, FieldDecorator<any>, JsonSchema]>([
        ['description', Field.Int({ description: 'How many' }), {
          description: 'How many',
          type: 'integer',
        }],
        ['example, as encode gives it', Field.Date({ example: new Date('2026-01-02T00:00:00Z') }), {
          examples: ['2026-01-02T00:00:00.000Z'],
          format: 'date-time',
          type: 'string',
        }],
        ['default given as a value', Field.Int({ default: 5 }), {
          default: 5,
          type: 'integer',
        }],
        ['default given as a factory', Field.Int({ default: () => 5 }), { type: 'integer' }],
        ['deprecated', Field.Int({ deprecated: true }), {
          deprecated: true,
          type: 'integer',
        }],
        ['secret, as writeOnly without example or default', Field.String({
          default: 'hunter2',
          example: 'hunter2',
          secret: true,
        }), {
          type: 'string',
          writeOnly: true,
        }],
        ['nullable, as a type list', Field.Int({ nullable: true }), { type: ['integer', 'null'] }],
        ['nullable on an Enum, as anyOf', Field.Enum({
          nullable: true,
          of: ['a'],
        }), {
          anyOf: [{
            enum: ['a'],
            type: 'string',
          }, { type: 'null' }],
        }],
        ['nullable on a class, as anyOf', Field.Object({
          nullable: true,
          of: Address,
        }), { anyOf: [{ $ref: '#/$defs/Address' }, { type: 'null' }] }],
      ])('should carry %s', (_case, field, schema) => {
        expect(documented(field)).toStrictEqual(schema)
      })

    })

    describe('when a class is documented', () => {

      it('should list its fields by input key, the required ones, and nested classes under $defs', () => {
        // Given:
        class Order {

          @Field.String({ alias: 'order-id' })
          id: string

          @Field.Int({ optional: true })
          count?: number

          @Field.Int({ default: 1 })
          page: number

          @Field.Int({ fallback: 1 })
          size: number

          @Field.Int({ when: () => true })
          limit: number

          @Field.String({ hidden: true })
          secret: string

          @Field.Object({ of: Address })
          address: Address

          @Field.Array({ of: Address })
          stops: Address[]

        }

        // When:
        const result = Schema.json({ of: Order })

        // Then:
        expect(result).toEqual({
          $defs: {
            Address: {
              properties: { city: { type: 'string' } },
              required: ['city'],
              type: 'object',
            },
          },
          $schema: 'https://json-schema.org/draft/2020-12/schema',
          properties: {
            address: { $ref: '#/$defs/Address' },
            count: { type: 'integer' },
            limit: { type: 'integer' },
            'order-id': { type: 'string' },
            page: {
              default: 1,
              type: 'integer',
            },
            size: { type: 'integer' },
            stops: {
              items: { $ref: '#/$defs/Address' },
              type: 'array',
            },
          },
          required: ['order-id', 'address', 'stops'],
          type: 'object',
        })
      })

      it('should leave out required and $defs when there are none', () => {
        // Given:
        class Filter {

          @Field.String({ optional: true })
          q?: string

        }

        // When:
        const result = Schema.json({ of: Filter })

        // Then:
        expect(result).toEqual({
          $schema: 'https://json-schema.org/draft/2020-12/schema',
          properties: { q: { type: 'string' } },
          type: 'object',
        })
      })

      it('should refer to itself as #', () => {
        // Given:
        class Tree {

          @Field.String()
          name: string

          @Field.Array({ of: Tree })
          children: Tree[]

        }

        // When:
        const result = Schema.json({ of: Tree })

        // Then:
        expect(result).toEqual(expect.objectContaining({
          properties: {
            children: {
              items: { $ref: '#' },
              type: 'array',
            },
            name: { type: 'string' },
          },
        }))
        expect(result).not.toHaveProperty('$defs')
      })

    })

  })

  describe('error paths', () => {

    it.each<[string, () => unknown]>([
      ['an of that is no class', () => Reflect.apply(Schema.json, undefined, [{ of: Field.String() }])],
      ['a nested class without a name', () => {
        const Anonymous = (() => class {})()

        Field.String()(Anonymous.prototype, 'city')

        class Holder {

          @Field.Object({ of: Anonymous })
          place: object

        }

        return Schema.json({ of: Holder })
      }],
    ])('should throw TypeFailure for %s', (_case, call) => {
      expect(call).toThrow(TypeFailure)
    })

  })

})

describe('Schema.openapi', () => {

  describe('happy path', () => {

    it('should give the components of the classes and those they nest, referred to by name', () => {
      // Given:
      class User {

        @Field.String()
        name: string

        @Field.Object({ of: Address })
        address: Address

      }

      // When:
      const result = Schema.openapi({ schemas: [User, Address] })

      // Then:
      expect(result).toEqual({
        schemas: {
          Address: {
            properties: { city: { type: 'string' } },
            required: ['city'],
            type: 'object',
          },
          User: {
            properties: {
              address: { $ref: '#/components/schemas/Address' },
              name: { type: 'string' },
            },
            required: ['name', 'address'],
            type: 'object',
          },
        },
      })
      expect(Object.keys(result.schemas)).toEqual(['User', 'Address'])
    })

    it('should name a mapped class with the characters a component name takes', () => {
      expect(Object.keys(Schema.openapi({ schemas: [Schema.Partial({ of: Address })] }).schemas)).toEqual(['PartialAddress'])
    })

    it('should define a class referred to twice once', () => {
      // Given:
      class Route {

        @Field.Object({ of: Address })
        from: Address

        @Field.Object({ of: Address })
        to: Address

      }

      // When:
      const result = Schema.openapi({ schemas: [Route] })

      // Then:
      expect(Object.keys(result.schemas)).toEqual(['Route', 'Address'])
    })

  })

  describe('error paths', () => {

    it.each<[string, () => unknown]>([
      ['no classes', () => Schema.openapi({ schemas: [] })],
      ['something that is no list', () => Reflect.apply(Schema.openapi, undefined, [{ schemas: 'Address' }])],
      ['two classes of one name', () => {
        const Other = (() => class Address {})()

        Field.Int()(Other.prototype, 'zip')

        return Schema.openapi({ schemas: [Address, Other] })
      }],
    ])('should throw TypeFailure for %s', (_case, call) => {
      expect(call).toThrow(TypeFailure)
    })

  })

})
