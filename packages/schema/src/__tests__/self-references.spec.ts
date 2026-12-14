import { TypeFailure } from '@ts-foundation/core/exceptions'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import {
  Field,
  FieldDecorator,
  JsonSchema,
  Schema,
} from '..'

import { holderOf } from './holder'

type Category = {
  children: Category[]
  name: string
}

const Category: z.ZodType<Category> = z.object({
  name: z.string(),
  get children () {
    return z.array(Category)
  },
})

/**
 * @description A tree written by hand: its root refers to itself, and to a definition of its own that refers back.
 */
const TREE = {
  $defs: {
    Leaf: {
      properties: {
        parent: { $ref: '#' },
        value: { type: 'number' },
      },
      required: ['value'],
      type: 'object',
    },
  },
  properties: {
    leaves: {
      items: { $ref: '#/$defs/Leaf' },
      type: 'array',
    },
    next: { $ref: '#' },
  },
  type: 'object',
}

const anything = z.unknown()

const NAME_REQUIRED = 'Field.Schema takes a name for a schema that refers to itself'

const VALID_CATEGORY = {
  children: [{
    children: [],
    name: 'Phones',
  }],
  name: 'Electronics',
}

const INVALID_CATEGORY = {
  children: [{ children: [] }],
  name: 'Electronics',
}

/**
 * @description Whether the document `Schema.json` gives for a class holding `field` accepts `{ value }`.
 */
const accepted = (field: FieldDecorator<any>, value: unknown): boolean => new Ajv2020({ strict: false })
  .validate(Schema.json({ of: holderOf(field) }), { value })

describe('Field.Schema referring to itself', () => {

  describe('happy path', () => {

    describe('when a recursive library schema is named', () => {

      it('should define it under $defs in Schema.json, its self-references pointing at the definition', () => {
        // Given:
        const sut = holderOf(Field.Schema({
          name: 'Category',
          schema: Category,
        }))

        // When:
        const json = Schema.json({ of: sut })

        // Then:
        expect(json).toMatchObject({
          $defs: {
            Category: {
              properties: {
                children: {
                  items: { $ref: '#/$defs/Category' },
                  type: 'array',
                },
                name: { type: 'string' },
              },
              type: 'object',
            },
          },
          properties: { value: { $ref: '#/$defs/Category' } },
        })
      })

      it.each<[string, unknown, boolean]>([
        ['a nested tree', VALID_CATEGORY, true],
        ['a child without a name', INVALID_CATEGORY, false],
      ])('should resolve its references in Ajv for %s', (_case, value, expected) => {
        expect(accepted(Field.Schema({
          name: 'Category',
          schema: Category,
        }), value)).toBe(expected)
      })

      it('should define it under components.schemas in Schema.openapi', () => {
        // Given:
        const sut = holderOf(Field.Schema({
          name: 'Category',
          schema: Category,
        }))

        // When:
        const { schemas } = Schema.openapi({ schemas: [sut] })

        // Then:
        expect(schemas).toMatchObject({
          Category: { properties: { children: { items: { $ref: '#/components/schemas/Category' } } } },
          FieldHolder: { properties: { value: { $ref: '#/components/schemas/Category' } } },
        })
      })

      it('should write it in place in Schema.describe, a reference to itself as any value', () => {
        // Given:
        const sut = holderOf(Field.Schema({
          name: 'Category',
          schema: Category,
        }))

        // When:
        const [field] = Schema.describe({ of: sut })

        // Then:
        expect(field?.json).toMatchObject({
          properties: {
            children: {
              items: {},
              type: 'array',
            },
            name: { type: 'string' },
          },
          type: 'object',
        })
        expect(JSON.stringify(field?.json)).not.toContain('$ref')
      })

    })

    describe('when a json_schema with definitions of its own is named', () => {

      it('should hoist each definition beside it as <name>.<key>', () => {
        // Given:
        const sut = holderOf(Field.Schema({
          json_schema: TREE,
          name: 'Tree',
          schema: anything,
        }))

        // When:
        const json = Schema.json({ of: sut })

        // Then:
        expect(json.$defs).toEqual({
          Tree: {
            properties: {
              leaves: {
                items: { $ref: '#/$defs/Tree.Leaf' },
                type: 'array',
              },
              next: { $ref: '#/$defs/Tree' },
            },
            type: 'object',
          },
          'Tree.Leaf': {
            properties: {
              parent: { $ref: '#/$defs/Tree' },
              value: { type: 'number' },
            },
            required: ['value'],
            type: 'object',
          },
        })
      })

      it.each<[string, unknown, boolean]>([
        ['a tree of leaves', {
          leaves: [{
            parent: {},
            value: 1,
          }],
          next: { leaves: [] },
        }, true],
        ['a leaf without a value', { leaves: [{}] }, false],
        ['a leaf whose parent is no tree', { leaves: [{
          parent: { next: 1 },
          value: 1,
        }] }, false],
      ])('should resolve its references in Ajv for %s', (_case, value, expected) => {
        expect(accepted(Field.Schema({
          json_schema: TREE,
          name: 'Tree',
          schema: anything,
        }), value)).toBe(expected)
      })

      it('should write every definition in place in Schema.describe', () => {
        // Given:
        const sut = holderOf(Field.Schema({
          json_schema: TREE,
          name: 'Tree',
          schema: anything,
        }))

        // When:
        const [field] = Schema.describe({ of: sut })

        // Then:
        expect(field?.json).toEqual({
          properties: {
            leaves: {
              items: {
                properties: {
                  parent: {},
                  value: { type: 'number' },
                },
                required: ['value'],
                type: 'object',
              },
              type: 'array',
            },
            next: {},
          },
          type: 'object',
        })
      })

    })

  })

  describe('edge cases', () => {

    describe('when a named schema does not refer to itself', () => {

      it('should still define it and refer to it, keeping the field\'s docs options beside the $ref', () => {
        // Given:
        const sut = holderOf(Field.Schema({
          description: 'A city',
          name: 'City',
          schema: z.string(),
        }))

        // When:
        const json = Schema.json({ of: sut })

        // Then:
        expect(json).toMatchObject({
          $defs: { City: { type: 'string' } },
          properties: {
            value: {
              $ref: '#/$defs/City',
              description: 'A city',
            },
          },
        })
      })

    })

    describe('when two classes hold one named schema', () => {

      it('should define it once', () => {
        // Given:
        const first = holderOf(Field.Schema({
          name: 'Category',
          schema: Category,
        }))

        class Shop {

          @Field.Schema({
            name: 'Category',
            schema: Category,
          })
          category: Category

        }

        // When:
        const { schemas } = Schema.openapi({ schemas: [first, Shop] })

        // Then:
        expect(Object.keys(schemas)).toEqual(['FieldHolder', 'Category', 'Shop'])
      })

    })

    describe('when a schema without a name only holds a $ref among its values', () => {

      it('should write it in place', () => {
        // Given:
        const sut = holderOf(Field.Schema({
          json_schema: { const: { $ref: '#' } },
          schema: anything,
        }))

        // When:
        const json = Schema.json({ of: sut })

        // Then:
        expect(json.properties).toEqual({ value: { const: { $ref: '#' } } })
      })

    })

    describe('when a schema refers to a document of its own by URI', () => {

      it('should leave the $ref as it is', () => {
        // Given:
        const sut = holderOf(Field.Schema({
          json_schema: { $ref: 'https://example.com/tree.json' },
          schema: anything,
        }))

        // When:
        const json = Schema.json({ of: sut })

        // Then:
        expect(json.properties).toEqual({ value: { $ref: 'https://example.com/tree.json' } })
      })

    })

  })

  describe('error paths', () => {

    it.each<[string, () => unknown, string]>([
      ['a recursive library schema without a name', () => Field.Schema({ schema: Category }), NAME_REQUIRED],
      ['a json_schema referring to its $defs without a name', () => Field.Schema({
        json_schema: TREE,
        schema: anything,
      }), NAME_REQUIRED],
      ['a name with a space', () => Field.Schema({
        name: 'A tree',
        schema: anything,
      }), 'Field.Schema takes a name made of letters, digits, _, . and -'],
      ['a reference to a place that is no definition', () => Field.Schema({
        json_schema: {
          properties: {
            a: { type: 'string' },
            b: { $ref: '#/properties/a' },
          },
        },
        name: 'Pair',
        schema: anything,
      }), 'Field.Schema: Pair refers to #/properties/a, which is not one of its definitions'],
      ['a reference to a missing definition', () => Field.Schema({
        json_schema: { $ref: '#/$defs/Missing' },
        name: 'Broken',
        schema: anything,
      }), 'Field.Schema: Broken refers to #/$defs/Missing, which is not one of its definitions'],
    ])('should throw TypeFailure when the decorator is applied for %s', (_case, call, message) => {
      expect(call).toThrow(new TypeFailure({ message }))
    })

    it.each<[string, () => JsonSchema]>([
      ['two different schemas of one name', () => {
        class Shop {

          @Field.Schema({
            name: 'Item',
            schema: z.string(),
          })
          first: string

          @Field.Schema({
            name: 'Item',
            schema: z.number(),
          })
          second: number

        }

        return Schema.json({ of: Shop })
      }],
      ['a schema named as a class defined before it', () => {
        class Item {

          @Field.String()
          name: string

        }

        class Shop {

          @Field.Object({ of: Item })
          first: Item

          @Field.Schema({
            name: 'Item',
            schema: z.string(),
          })
          second: string

        }

        return Schema.json({ of: Shop })
      }],
      ['a class named as a schema defined before it', () => {
        class Item {

          @Field.String()
          name: string

        }

        class Shop {

          @Field.Schema({
            name: 'Item',
            schema: z.string(),
          })
          first: string

          @Field.Object({ of: Item })
          second: Item

        }

        return Schema.json({ of: Shop })
      }],
    ])('should throw TypeFailure when the document is built for %s', (_case, call) => {
      expect(call).toThrow(new TypeFailure({ message: 'Schema.json: two schemas are named Item' }))
    })

  })

})

describe('Schema.openapi with definitions', () => {

  describe('when a definition is given beside the classes', () => {

    it('should write it after them, its self-references and $defs rewritten, without $schema', () => {
      // When:
      const { schemas } = Schema.openapi({
        definitions: {
          Tree: {
            $schema: 'https://json-schema.org/draft/2020-12/schema',
            ...TREE,
          },
        },
        schemas: [holderOf(Field.String())],
      })

      // Then:
      expect(Object.keys(schemas)).toEqual(['FieldHolder', 'Tree', 'Tree.Leaf'])
      expect(schemas.Tree).toEqual({
        properties: {
          leaves: {
            items: { $ref: '#/components/schemas/Tree.Leaf' },
            type: 'array',
          },
          next: { $ref: '#/components/schemas/Tree' },
        },
        type: 'object',
      })
    })

  })

  describe('when only definitions are given', () => {

    it('should write them', () => {
      expect(Schema.openapi({
        definitions: { City: { type: 'string' } },
        schemas: [],
      })).toEqual({ schemas: { City: { type: 'string' } } })
    })

  })

  describe('when a definition has an invalid name', () => {

    it('should throw TypeFailure', () => {
      expect(() => Schema.openapi({
        definitions: { 'A city': { type: 'string' } },
        schemas: [],
      })).toThrow(new TypeFailure({ message: 'Schema.openapi: A city is no name of letters, digits, _, . and -' }))
    })

  })

  describe('when neither classes nor definitions are given', () => {

    it('should throw TypeFailure', () => {
      expect(() => Schema.openapi({ schemas: [] }))
        .toThrow(new TypeFailure({ message: 'Schema.openapi takes a list of classes as schemas' }))
    })

  })

})
