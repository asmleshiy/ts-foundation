import { TypeFailure } from '@ts-foundation/core/exceptions'
import { Field, Schema, StandardSchema } from '@ts-foundation/schema'
import { type } from 'arktype'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import {
  OpenApi,
  OpenApiDocument,
  OpenApiOperation,
  OpenApiSchema,
} from '..'

class Account {

  @Field.Uuid()
  id: string

}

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

const Page = z.object({
  name: z.string(),
  page: z.number().default(1),
})

const INFO = {
  title: 'Shop',
  version: '1.0.0',
}

/**
 * @description A Standard Schema of a library that gives no JSON Schema, as Valibot's.
 */
const valibotLike: StandardSchema<string> = {
  '~standard': {
    validate: (value: unknown) => typeof value === 'string' ? { value } : { issues: [{ message: 'Not a string' }] },
    vendor: 'valibot',
    version: 1,
  },
}

/**
 * @description A value given where a schema is expected, as untyped JavaScript could.
 */
const NOT_A_SCHEMA: OpenApiSchema = JSON.parse('42')

const NO_JSON_SCHEMA = 'the body of POST /items: its library gives no JSON Schema; document it with json_schema'
const TRANSFORM_FAILURE = 'Transforms cannot be represented in JSON Schema'
const CANNOT_WRITE_REASON = `its library cannot write its JSON Schema (${ TRANSFORM_FAILURE })`
const CANNOT_WRITE = `the response 200 of GET /items: ${ CANNOT_WRITE_REASON }; document it with json_schema`
const NAME_REQUIRED = 'the response 200 of GET /items refers to itself; give it a name'
const NO_SCHEMA = 'the body of POST /items takes a class or a Standard Schema'

const documentOf = (...operations: OpenApiOperation[]): OpenApiDocument => OpenApi.document({
  info: INFO,
  operations,
})

const get = (of: OpenApiSchema | readonly [OpenApiSchema]): OpenApiOperation => ({
  method: 'get',
  path: '/items',
  responses: { 200: { of } },
})

const post = (body: OpenApiSchema): OpenApiOperation => ({
  body,
  method: 'post',
  path: '/items',
  responses: { 204: {} },
})

const bodyOf = (document: OpenApiDocument): unknown => document.paths['/items']?.post?.requestBody

const responseOf = (document: OpenApiDocument): unknown => document.paths['/items']?.get?.responses

describe('OpenApi.document with Standard Schemas', () => {

  describe('happy path', () => {

    describe('when a body is a Standard Schema', () => {

      it('should write its library\'s input JSON Schema in place, without $schema', () => {
        // When:
        const document = documentOf(post(Page))

        // Then:
        expect(bodyOf(document)).toEqual({
          content: {
            'application/json': {
              schema: {
                properties: {
                  name: { type: 'string' },
                  page: {
                    default: 1,
                    type: 'number',
                  },
                },
                required: ['name'],
                type: 'object',
              },
            },
          },
          required: true,
        })
        expect(document.components).toBeUndefined()
      })

      it('should write an ArkType morph by its input', () => {
        // When:
        const document = documentOf(post(type({ n: 'string.numeric.parse' })))

        // Then:
        expect(bodyOf(document)).toMatchObject({
          content: { 'application/json': { schema: { properties: { n: { type: 'string' } } } } },
        })
      })

    })

    describe('when a response is a Standard Schema', () => {

      it('should write its library\'s output JSON Schema', () => {
        // When:
        const document = documentOf(get(Page))

        // Then:
        expect(responseOf(document)).toEqual({
          200: {
            content: {
              'application/json': {
                schema: {
                  additionalProperties: false,
                  properties: {
                    name: { type: 'string' },
                    page: {
                      default: 1,
                      type: 'number',
                    },
                  },
                  required: ['name', 'page'],
                  type: 'object',
                },
              },
            },
            description: 'OK',
          },
        })
      })

      it('should write an ArkType morph by its output', () => {
        // When:
        const document = documentOf(get(type({ n: 'string.numeric.parse' })))

        // Then:
        expect(responseOf(document)).toMatchObject({
          200: { content: { 'application/json': { schema: { properties: { n: { type: 'number' } } } } } },
        })
      })

      it('should write [schema] as an array of it', () => {
        // When:
        const document = documentOf(get([z.string()]))

        // Then:
        expect(responseOf(document)).toMatchObject({
          200: {
            content: {
              'application/json': {
                schema: {
                  items: { type: 'string' },
                  type: 'array',
                },
              },
            },
          },
        })
      })

      it('should wrap it in the envelope', () => {
        // When:
        const document = OpenApi.document({
          envelope: ({ schema }) => ({
            properties: { data: schema },
            type: 'object',
          }),
          info: INFO,
          operations: [get(z.string())],
        })

        // Then:
        expect(responseOf(document)).toMatchObject({
          200: {
            content: {
              'application/json': {
                schema: {
                  properties: { data: { type: 'string' } },
                  type: 'object',
                },
              },
            },
          },
        })
      })

      it('should document a shared response of the document in every operation', () => {
        // When:
        const document = OpenApi.document({
          info: INFO,
          operations: [post(z.string())],
          responses: { 500: { of: z.object({ message: z.string() }) } },
        })

        // Then:
        expect(document.paths['/items']?.post?.responses).toMatchObject({
          500: { content: { 'application/json': { schema: { properties: { message: { type: 'string' } } } } } },
        })
      })

    })

    describe('when a schema is named', () => {

      it('should put it under the components and refer to it', () => {
        // When:
        const document = documentOf(post({
          name: 'Page',
          schema: Page,
        }))

        // Then:
        expect(bodyOf(document)).toMatchObject({
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Page' } } },
        })
        expect(document.components?.schemas).toEqual({
          Page: {
            properties: {
              name: { type: 'string' },
              page: {
                default: 1,
                type: 'number',
              },
            },
            required: ['name'],
            type: 'object',
          },
        })
      })

      it('should point the self-references of a recursive schema at its component', () => {
        // When:
        const document = documentOf(get({
          name: 'Category',
          schema: Category,
        }))

        // Then:
        expect(responseOf(document)).toMatchObject({
          200: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Category' } } } },
        })
        expect(document.components?.schemas).toMatchObject({
          Category: { properties: { children: { items: { $ref: '#/components/schemas/Category' } } } },
        })
      })

      it('should write a schema named in several operations once', () => {
        // Given:
        const named = {
          name: 'Category',
          schema: Category,
        }

        // When:
        const document = documentOf(get(named), {
          ...get(named),
          path: '/other',
        })

        // Then:
        expect(Object.keys(document.components?.schemas ?? {})).toEqual(['Category'])
      })

      it('should put its components after the classes', () => {
        // When:
        const document = documentOf(get({
          name: 'Page',
          schema: Page,
        }), post(Account))

        // Then:
        expect(Object.keys(document.components?.schemas ?? {})).toEqual(['Account', 'Page'])
      })

    })

    describe('when a schema is made by Schema.standard of a class', () => {

      it.each<[string, OpenApiSchema]>([
        ['bare', Schema.standard({ of: Account })],
        ['with a name', {
          name: 'Other',
          schema: Schema.standard({ of: Account }),
        }],
      ])('should document it as its class, %s', (_case, of) => {
        // When:
        const document = documentOf(get(of))

        // Then:
        expect(responseOf(document)).toMatchObject({
          200: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Account' } } } },
        })
        expect(Object.keys(document.components?.schemas ?? {})).toEqual(['Account'])
      })

    })

    describe('when a schema is documented by json_schema', () => {

      it('should write it as given, without $schema, for a library that gives none', () => {
        // When:
        const document = documentOf(post({
          json_schema: {
            $schema: 'http://json-schema.org/draft-07/schema#',
            type: 'string',
          },
          schema: valibotLike,
        }))

        // Then:
        expect(bodyOf(document)).toMatchObject({ content: { 'application/json': { schema: { type: 'string' } } } })
      })

      it('should write it for a side its library cannot write', () => {
        // When:
        const document = documentOf(get({
          json_schema: { type: 'number' },
          schema: z.string().transform(Number),
        }))

        // Then:
        expect(responseOf(document)).toMatchObject({
          200: { content: { 'application/json': { schema: { type: 'number' } } } },
        })
      })

    })

    describe('when parameters are an object schema', () => {

      it('should give one parameter per property, required when listed', () => {
        // When:
        const document = documentOf({
          headers: z.object({ 'x-trace': z.string() }),
          method: 'get',
          params: z.object({ id: z.uuid().meta({ deprecated: true }) }),
          path: '/items/:id/:slug',
          query: z.object({ page: z.coerce.number().optional().describe('The page') }),
          responses: { 204: {} },
        })

        // Then:
        expect(document.paths['/items/{id}/{slug}']?.get?.parameters).toEqual([
          {
            deprecated: true,
            in: 'path',
            name: 'id',
            required: true,
            schema: expect.objectContaining({
              deprecated: true,
              format: 'uuid',
            }),
          },
          {
            in: 'path',
            name: 'slug',
            required: true,
            schema: { type: 'string' },
          },
          {
            description: 'The page',
            in: 'query',
            name: 'page',
            schema: {
              description: 'The page',
              type: 'number',
            },
          },
          {
            in: 'header',
            name: 'x-trace',
            required: true,
            schema: { type: 'string' },
          },
        ])
      })

      it('should read the fields of a Schema.standard of a class', () => {
        // When:
        const document = documentOf({
          method: 'get',
          path: '/items/:id',
          params: Schema.standard({ of: Account }),
          responses: { 204: {} },
        })

        // Then:
        expect(document.paths['/items/{id}']?.get?.parameters).toEqual([
          expect.objectContaining({
            in: 'path',
            name: 'id',
            required: true,
          }),
        ])
        expect(document.components).toBeUndefined()
      })

    })

  })

  describe('error paths', () => {

    it.each<[string, () => unknown, string]>([
      ['a library that gives no JSON Schema', () => documentOf(post(valibotLike)), NO_JSON_SCHEMA],
      ['a side its library cannot write', () => documentOf(get(z.string().transform(Number))), CANNOT_WRITE],
      ['a schema that refers to itself without a name', () => documentOf(get(Category)), NAME_REQUIRED],
      ['a query that is no object schema', () => documentOf({
        ...get(z.string()),
        query: z.string(),
      }), 'the query of GET /items takes an object schema, one parameter per property'],
      ['a name with a space', () => documentOf(post({
        name: 'A page',
        schema: Page,
      })), 'the body of POST /items takes a name made of letters, digits, _, . and -'],
      ['two different schemas of one name', () => documentOf(post({
        name: 'Item',
        schema: z.string(),
      }), get({
        name: 'Item',
        schema: z.number(),
      })), 'two schemas are named Item'],
      ['a body that is no schema', () => documentOf(post(NOT_A_SCHEMA)), NO_SCHEMA],
    ])('should throw TypeFailure naming the operation for %s', (_case, call, message) => {
      expect(call).toThrow(new TypeFailure({ message: `OpenApi.document: ${ message }` }))
    })

    it('should throw TypeFailure for a schema named as a class', () => {
      // Given:
      const call = (): unknown => documentOf(post(Account), get({
        name: 'Account',
        schema: z.string(),
      }))

      // Then:
      expect(call).toThrow(new TypeFailure({ message: 'Schema.openapi: two schemas are named Account' }))
    })

  })

})
