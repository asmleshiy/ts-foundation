import { faker } from '@faker-js/faker'
import { TypeFailure } from '@ts-foundation/core/exceptions'
import { Combine } from '@ts-foundation/core/types'
import { Field, FieldAlias, JsonSchema } from '@ts-foundation/schema'
import {
  describe,
  expect,
  it,
} from 'vitest'

import { OpenApi, OpenApiDocumentArgs, OpenApiMethod } from '..'

class SomeBody {

  @Field.String()
  name: string

}

class SomeAccount {

  @Field.Uuid()
  id: string

}

class SomeError {

  @Field.String()
  message: string

}

class SomeQuery {

  @Field.Int({
    deprecated: true,
    description: 'The page to read',
  })
  page: number

  @Field.Int({ default: 20 })
  limit: number

  @Field.String({ optional: true })
  search?: string

  @Field.String({ when: () => true })
  cursor: string

  @Field.String({ fallback: 'asc' })
  order: string

  @Field.String({ alias: FieldAlias.CamelCase })
  sort_by: string

  @Field.String({ hidden: true })
  internal: string

}

class SomeParams {

  @Field.Uuid({ optional: true })
  id: string

}

class SomeCard {

  @Field.Enum({ of: ['card'] })
  kind: 'card'

  @Field.String({ secret: true })
  token: string

}

class SomeBank {

  @Field.Enum({ of: ['bank'] })
  kind: 'bank'

  @Field.String()
  iban: string

}

class SomePayment {

  @Field.OneOf({ by: 'kind', of: { bank: SomeBank, card: SomeCard } })
  method: SomeBank | SomeCard

}

/**
 * @description Every `$ref` and discriminator mapping in `value`, as written.
 */
const refsIn = (value: unknown): string[] => {
  if (typeof value !== 'object' || value === null) return []

  const own = Object.entries(value).flatMap(([key, held]) => {
    if (key === '$ref' && typeof held === 'string') return [held]
    if (key === 'mapping' && typeof held === 'object' && held !== null) return Object.values(held).filter(ref => typeof ref === 'string')

    return []
  })

  return [...own, ...Object.values(value).flatMap(refsIn)]
}

class SomeHeaders {

  @Field.String({ alias: 'x-tenant' })
  tenant: string

}

const info = {
  title: 'some-api',
  version: '1.0.0',
}

const documentOf = (args: Omit<OpenApiDocumentArgs, 'info'>): ReturnType<typeof OpenApi.document> => OpenApi.document({
  ...args,
  info,
})

type OperationArgs = Combine<
  & Omit<OpenApiDocumentArgs, 'info'>
  & {
    at: string
    method: OpenApiMethod
  }
>

const operationOf = ({ at, method, ...args }: OperationArgs): JsonSchema => {
  const operation = documentOf(args).paths[at]?.[method]

  expect(operation).toBeDefined()

  return operation as JsonSchema
}

describe('OpenApi', () => {

  describe(OpenApi.document.name, () => {

    describe('happy path', () => {

      describe('when operations are given', () => {

        it('should give an OpenAPI 3.1.1 document with its info', () => {
          // When:
          const document = documentOf({ operations: [] })

          // Then:
          expect(document).toEqual({
            info,
            openapi: '3.1.1',
            paths: {},
          })
        })

        it('should write a router path segment as an OpenAPI one', () => {
          // When:
          const document = documentOf({
            operations: [
              {
                method: 'get',
                path: '/accounts/:id/items/:item_id',
                responses: { 200: {} },
              },
            ],
          })

          // Then:
          expect(Object.keys(document.paths)).toEqual(['/accounts/{id}/items/{item_id}'])
        })

        it('should keep the operations of one path under it, by method', () => {
          // When:
          const document = documentOf({
            operations: [
              {
                method: 'get',
                path: '/accounts',
                responses: { 200: {} },
              },
              {
                method: 'post',
                path: '/accounts',
                responses: { 201: {} },
              },
            ],
          })

          // Then:
          expect(Object.keys(document.paths['/accounts'] ?? {})).toEqual(['get', 'post'])
        })

        it('should document what the operation says of itself', () => {
          // Given:
          const description = faker.lorem.sentence()
          const operation_id = faker.string.alpha(8)
          const summary = faker.lorem.words(3)

          // When:
          const operation = operationOf({
            at: '/accounts',
            method: 'get',
            operations: [
              {
                deprecated: true,
                description,
                method: 'get',
                operation_id,
                path: '/accounts',
                responses: { 200: {} },
                summary,
                tags: ['accounts'],
              },
            ],
          })

          // Then:
          expect(operation).toEqual({
            deprecated: true,
            description,
            operationId: operation_id,
            responses: { 200: { description: 'OK' } },
            summary,
            tags: ['accounts'],
          })
        })

        it('should give servers and tags of the document', () => {
          // Given:
          const servers = [{ url: faker.internet.url() }]
          const tags = [{ name: 'accounts' }]

          // When:
          const document = documentOf({
            operations: [],
            servers,
            tags,
          })

          // Then:
          expect(document.servers).toEqual(servers)
          expect(document.tags).toEqual(tags)
        })

      })

      describe('when an operation takes a body', () => {

        it('should refer to its class as a required JSON body', () => {
          // When:
          const operation = operationOf({
            at: '/bodies',
            method: 'post',
            operations: [
              {
                body: SomeBody,
                method: 'post',
                path: '/bodies',
                responses: { 201: {} },
              },
            ],
          })

          // Then:
          expect(operation.requestBody).toEqual({
            content: { 'application/json': { schema: { $ref: '#/components/schemas/SomeBody' } } },
            required: true,
          })
        })

        it('should document the body under its media type', () => {
          // When:
          const operation = operationOf({
            at: '/bodies',
            method: 'post',
            operations: [
              {
                body: SomeBody,
                body_media_type: 'application/x-www-form-urlencoded',
                method: 'post',
                path: '/bodies',
                responses: { 201: {} },
              },
            ],
          })

          // Then:
          expect(operation.requestBody).toEqual({
            content: { 'application/x-www-form-urlencoded': { schema: { $ref: '#/components/schemas/SomeBody' } } },
            required: true,
          })
        })

        it('should put its class under the components', () => {
          // When:
          const document = documentOf({
            operations: [
              {
                body: SomeBody,
                method: 'post',
                path: '/bodies',
                responses: { 201: {} },
              },
            ],
          })

          // Then:
          expect(Object.keys(document.components?.schemas ?? {})).toEqual(['SomeBody'])
        })

        it('should document a Field.OneOf in it with a discriminator, each class a component', () => {
          // When:
          const document = documentOf({
            operations: [
              {
                body: SomePayment,
                method: 'post',
                path: '/payments',
                responses: { 201: {} },
              },
            ],
          })

          // Then:
          const schemas = document.components?.schemas ?? {}

          expect(Object.keys(schemas).sort()).toEqual(['SomeBank', 'SomeCard', 'SomePayment'])
          expect(schemas.SomePayment).toEqual(expect.objectContaining({
            properties: {
              method: {
                discriminator: {
                  mapping: { bank: '#/components/schemas/SomeBank', card: '#/components/schemas/SomeCard' },
                  propertyName: 'kind',
                },
                oneOf: [{ $ref: '#/components/schemas/SomeBank' }, { $ref: '#/components/schemas/SomeCard' }],
              },
            },
          }))
          expect(refsIn(document).filter(ref => !(ref.replace('#/components/schemas/', '') in schemas))).toEqual([])
        })

      })

      describe('when an operation takes a query class', () => {

        it('should give one parameter per field, named by its alias and required as the field is', () => {
          // When:
          const operation = operationOf({
            at: '/search',
            method: 'get',
            operations: [
              {
                method: 'get',
                path: '/search',
                query: SomeQuery,
                responses: { 200: {} },
              },
            ],
          })

          // Then:
          expect(operation.parameters).toEqual([
            {
              deprecated: true,
              description: 'The page to read',
              in: 'query',
              name: 'page',
              required: true,
              schema: expect.objectContaining({ type: 'integer' }),
            },
            {
              in: 'query',
              name: 'limit',
              schema: expect.objectContaining({ type: 'integer' }),
            },
            {
              in: 'query',
              name: 'search',
              schema: expect.objectContaining({ type: 'string' }),
            },
            {
              in: 'query',
              name: 'cursor',
              schema: expect.objectContaining({ type: 'string' }),
            },
            {
              in: 'query',
              name: 'order',
              schema: expect.objectContaining({ type: 'string' }),
            },
            {
              in: 'query',
              name: 'sortBy',
              required: true,
              schema: expect.objectContaining({ type: 'string' }),
            },
          ])
        })

      })

      describe('when an operation takes path parameters', () => {

        it('should require every one of them, an optional field included', () => {
          // When:
          const operation = operationOf({
            at: '/accounts/{id}',
            method: 'get',
            operations: [
              {
                method: 'get',
                params: SomeParams,
                path: '/accounts/:id',
                responses: { 200: {} },
              },
            ],
          })

          // Then:
          expect(operation.parameters).toEqual([
            {
              in: 'path',
              name: 'id',
              required: true,
              schema: expect.objectContaining({ format: 'uuid' }),
            },
          ])
        })

        it('should document a path name no field names as a required string', () => {
          // When:
          const operation = operationOf({
            at: '/accounts/{id}/items/{item_id}',
            method: 'get',
            operations: [
              {
                method: 'get',
                params: SomeParams,
                path: '/accounts/:id/items/:item_id',
                responses: { 200: {} },
              },
            ],
          })

          // Then:
          expect(operation.parameters).toEqual([
            expect.objectContaining({ name: 'id' }),
            {
              in: 'path',
              name: 'item_id',
              required: true,
              schema: { type: 'string' },
            },
          ])
        })

      })

      describe('when an operation takes headers', () => {

        it('should give one header parameter per field', () => {
          // When:
          const operation = operationOf({
            at: '/accounts',
            method: 'get',
            operations: [
              {
                headers: SomeHeaders,
                method: 'get',
                path: '/accounts',
                responses: { 200: {} },
              },
            ],
          })

          // Then:
          expect(operation.parameters).toEqual([
            {
              in: 'header',
              name: 'x-tenant',
              required: true,
              schema: expect.objectContaining({ type: 'string' }),
            },
          ])
        })

      })

      describe('when an operation gives parameters of its own', () => {

        it('should add them after those of its classes', () => {
          // Given:
          const parameter = {
            in: 'header',
            name: 'x-api-version',
            required: true,
          }

          // When:
          const operation = operationOf({
            at: '/accounts',
            method: 'get',
            operations: [
              {
                headers: SomeHeaders,
                method: 'get',
                parameters: [parameter],
                path: '/accounts',
                responses: { 200: {} },
              },
            ],
          })

          // Then:
          expect(operation.parameters).toEqual([
            expect.objectContaining({ name: 'x-tenant' }),
            parameter,
          ])
        })

      })

      describe('when an operation gives responses', () => {

        it('should refer to the class of a response', () => {
          // When:
          const operation = operationOf({
            at: '/accounts',
            method: 'get',
            operations: [
              {
                method: 'get',
                path: '/accounts',
                responses: { 200: { of: SomeAccount } },
              },
            ],
          })

          // Then:
          expect(operation.responses).toEqual({
            200: {
              content: { 'application/json': { schema: { $ref: '#/components/schemas/SomeAccount' } } },
              description: 'OK',
            },
          })
        })

        it('should give an array of a class given in a list', () => {
          // When:
          const operation = operationOf({
            at: '/accounts',
            method: 'get',
            operations: [
              {
                method: 'get',
                path: '/accounts',
                responses: { 200: { of: [SomeAccount] } },
              },
            ],
          })

          // Then:
          expect(operation.responses).toEqual({
            200: {
              content: {
                'application/json': {
                  schema: {
                    items: { $ref: '#/components/schemas/SomeAccount' },
                    type: 'array',
                  },
                },
              },
              description: 'OK',
            },
          })
        })

        it('should give a JSON Schema as is', () => {
          // Given:
          const schema = { type: 'boolean' }

          // When:
          const operation = operationOf({
            at: '/flags',
            method: 'get',
            operations: [
              {
                method: 'get',
                path: '/flags',
                responses: { 200: { schema } },
              },
            ],
          })

          // Then:
          expect(operation.responses).toEqual({
            200: {
              content: { 'application/json': { schema } },
              description: 'OK',
            },
          })
        })

        it('should give a response without content and its reason phrase', () => {
          // When:
          const operation = operationOf({
            at: '/accounts/{id}',
            method: 'delete',
            operations: [
              {
                method: 'delete',
                path: '/accounts/:id',
                responses: { 204: {} },
              },
            ],
          })

          // Then:
          expect(operation.responses).toEqual({ 204: { description: 'No Content' } })
        })

        it('should keep a description given', () => {
          // Given:
          const description = faker.lorem.sentence()

          // When:
          const operation = operationOf({
            at: '/accounts',
            method: 'get',
            operations: [
              {
                method: 'get',
                path: '/accounts',
                responses: { 200: { description } },
              },
            ],
          })

          // Then:
          expect(operation.responses).toEqual({ 200: { description } })
        })

        it('should describe a default response as a response', () => {
          // When:
          const operation = operationOf({
            at: '/accounts',
            method: 'get',
            operations: [
              {
                method: 'get',
                path: '/accounts',
                responses: { default: {} },
              },
            ],
          })

          // Then:
          expect(operation.responses).toEqual({ default: { description: 'Response' } })
        })

      })

      describe('when a response gives a media type', () => {

        it('should document its content under it, the envelope left out', () => {
          // When:
          const operation = operationOf({
            at: '/exports',
            envelope: ({ schema }) => ({ properties: { data: schema } }),
            method: 'get',
            operations: [
              {
                method: 'get',
                path: '/exports',
                responses: {
                  200: {
                    media_type: 'text/csv',
                    schema: { type: 'string' },
                  },
                },
              },
            ],
          })

          // Then:
          expect(operation.responses).toEqual({
            200: {
              content: { 'text/csv': { schema: { type: 'string' } } },
              description: 'OK',
            },
          })
        })

        it('should document the content without a schema when none is given', () => {
          // When:
          const operation = operationOf({
            at: '/page',
            method: 'get',
            operations: [
              {
                method: 'get',
                path: '/page',
                responses: { 200: { media_type: 'text/html' } },
              },
            ],
          })

          // Then:
          expect(operation.responses).toStrictEqual({
            200: {
              content: { 'text/html': {} },
              description: 'OK',
            },
          })
        })

        it('should wrap JSON content of another media type in the envelope', () => {
          // When:
          const operation = operationOf({
            at: '/accounts',
            envelope: ({ schema }) => ({ properties: { error: schema } }),
            method: 'get',
            operations: [
              {
                method: 'get',
                path: '/accounts',
                responses: {
                  400: {
                    media_type: 'application/problem+json',
                    schema: { type: 'object' },
                  },
                },
              },
            ],
          })

          // Then:
          expect(operation.responses).toEqual({
            400: {
              content: { 'application/problem+json': { schema: { properties: { error: { type: 'object' } } } } },
              description: 'Bad Request',
            },
          })
        })

      })

      describe('when a response gives headers', () => {

        it('should document them by name', () => {
          // Given:
          const description = faker.lorem.sentence()

          // When:
          const operation = operationOf({
            at: '/accounts',
            method: 'post',
            operations: [
              {
                method: 'post',
                path: '/accounts',
                responses: {
                  201: {
                    headers: {
                      location: {
                        description,
                        required: true,
                        schema: { type: 'string' },
                      },
                      'x-trace': { schema: { type: 'string' } },
                    },
                  },
                },
              },
            ],
          })

          // Then:
          expect(operation.responses).toEqual({
            201: {
              description: 'Created',
              headers: {
                location: {
                  description,
                  required: true,
                  schema: { type: 'string' },
                },
                'x-trace': { schema: { type: 'string' } },
              },
            },
          })
        })

        it('should leave out headers given empty', () => {
          // When:
          const operation = operationOf({
            at: '/accounts',
            method: 'get',
            operations: [
              {
                method: 'get',
                path: '/accounts',
                responses: { 200: { headers: {} } },
              },
            ],
          })

          // Then:
          expect(operation.responses).toEqual({ 200: { description: 'OK' } })
        })

      })

      describe('when the document gives responses of its own', () => {

        it('should add them to every operation not giving that status', () => {
          // When:
          const operation = operationOf({
            at: '/accounts',
            method: 'get',
            operations: [
              {
                method: 'get',
                path: '/accounts',
                responses: {
                  200: {},
                  404: { description: 'Not there' },
                },
              },
            ],
            responses: {
              404: { of: SomeError },
              500: { of: SomeError },
            },
          })

          // Then:
          expect(operation.responses).toEqual({
            200: { description: 'OK' },
            404: { description: 'Not there' },
            500: {
              content: { 'application/json': { schema: { $ref: '#/components/schemas/SomeError' } } },
              description: 'Internal Server Error',
            },
          })
        })

      })

      describe('when the document gives schemas', () => {

        it('should put them under the components', () => {
          // When:
          const document = documentOf({
            operations: [],
            schemas: [SomeError],
          })

          // Then:
          expect(Object.keys(document.components?.schemas ?? {})).toEqual(['SomeError'])
        })

      })

      describe('when the document gives an envelope', () => {

        it('should wrap the schema of every response with content, with its status', () => {
          // When:
          const operation = operationOf({
            at: '/accounts',
            envelope: ({ schema, status }) => ({
              properties: { [status === 200 ? 'data' : 'error']: schema },
              type: 'object',
            }),
            method: 'get',
            operations: [
              {
                method: 'get',
                path: '/accounts',
                responses: {
                  200: { of: SomeAccount },
                  204: {},
                },
              },
            ],
            responses: { 500: { of: SomeError } },
          })

          // Then:
          expect(operation.responses).toEqual({
            200: {
              content: {
                'application/json': {
                  schema: {
                    properties: { data: { $ref: '#/components/schemas/SomeAccount' } },
                    type: 'object',
                  },
                },
              },
              description: 'OK',
            },
            204: { description: 'No Content' },
            500: {
              content: {
                'application/json': {
                  schema: {
                    properties: { error: { $ref: '#/components/schemas/SomeError' } },
                    type: 'object',
                  },
                },
              },
              description: 'Internal Server Error',
            },
          })
        })

      })

    })

    describe('edge cases', () => {

      describe('when an operation gives no optional parts', () => {

        it('should leave them out', () => {
          // When:
          const operation = operationOf({
            at: '/accounts',
            method: 'get',
            operations: [
              {
                deprecated: false,
                method: 'get',
                path: '/accounts',
                responses: { 200: {} },
                tags: [],
              },
            ],
          })

          // Then:
          expect(operation).toEqual({ responses: { 200: { description: 'OK' } } })
        })

      })

      describe('when the document names no class', () => {

        it('should give no components', () => {
          // When:
          const document = documentOf({
            operations: [
              {
                method: 'get',
                path: '/accounts',
                responses: { 200: { schema: { type: 'object' } } },
              },
            ],
          })

          // Then:
          expect(document).not.toHaveProperty('components')
        })

      })

      describe('when servers and tags are empty', () => {

        it('should leave them out', () => {
          // When:
          const document = documentOf({
            operations: [],
            servers: [],
            tags: [],
          })

          // Then:
          expect(document).not.toHaveProperty('servers')
          expect(document).not.toHaveProperty('tags')
        })

      })

    })

    describe('error paths', () => {

      describe('when two operations share a method and a path', () => {

        it('should throw TypeFailure', () => {
          // When:
          const act = (): unknown => documentOf({
            operations: [
              {
                method: 'get',
                path: '/accounts/:id',
                responses: { 200: {} },
              },
              {
                method: 'get',
                path: '/accounts/{id}',
                responses: { 200: {} },
              },
            ],
          })

          // Then:
          expect(act).toThrow(new TypeFailure({ message: 'OpenApi.document: two operations are get /accounts/{id}' }))
        })

      })

      describe('when an operation has no HTTP method', () => {

        it('should throw TypeFailure', () => {
          // When:
          const act = (): unknown => documentOf({
            operations: [
              {
                method: 'trace' as OpenApiMethod,
                path: '/accounts',
                responses: { 200: {} },
              },
            ],
          })

          // Then:
          expect(act).toThrow(new TypeFailure({ message: 'OpenApi.document: trace is no HTTP method' }))
        })

      })

      describe('when a response gives both of and schema', () => {

        it('should throw TypeFailure', () => {
          // When:
          const act = (): unknown => documentOf({
            operations: [
              {
                method: 'get',
                path: '/accounts',
                responses: {
                  200: {
                    of: SomeAccount,
                    schema: { type: 'object' },
                  },
                },
              },
            ],
          })

          // Then:
          expect(act).toThrow(new TypeFailure({ message: 'OpenApi.document: the response 200 takes of or schema, not both' }))
        })

      })

      describe('when operations are no list', () => {

        it('should throw TypeFailure', () => {
          // When:
          const act = (): unknown => OpenApi.document({
            info,
            operations: {} as OpenApiDocumentArgs['operations'],
          })

          // Then:
          expect(act).toThrow(new TypeFailure({ message: 'OpenApi.document: takes a list of operations' }))
        })

      })

    })

  })

  describe(OpenApi.page.name, () => {

    describe('when a title and a url are given', () => {

      it('should load the pinned Scalar script reading the url', () => {
        // When:
        const html = OpenApi.page({
          title: 'some-api',
          url: '/docs/openapi.json',
        })

        // Then:
        expect(html).toContain('<title>some-api</title>')
        expect(html).toContain('<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.77.0"></script>')
        expect(html).toContain('<script>Scalar.createApiReference(\'#app\', {"url":"/docs/openapi.json"})</script>')
      })

    })

    describe('when sources are given', () => {

      it('should let the reader choose among them', () => {
        // Given:
        const sources = [
          {
            title: 'some-api',
            url: '/docs/openapi.json',
          },
          {
            title: 'some-api v2',
            url: '/docs/openapi.json?version=2',
          },
        ]

        // When:
        const html = OpenApi.page({
          sources,
          title: 'some-api',
        })

        // Then:
        expect(html).toContain(`Scalar.createApiReference('#app', ${ JSON.stringify({ sources }) })`)
      })

    })

    describe('when neither or both of url and sources are given', () => {

      it.each([
        {
          title: 'some-api',
        },
        {
          sources: [],
          title: 'some-api',
        },
        {
          sources: [
            {
              title: 'some-api',
              url: '/a.json',
            },
          ],
          title: 'some-api',
          url: '/b.json',
        },
      ])('should throw TypeFailure for %j', args => {
        expect(() => OpenApi.page(args)).toThrow(new TypeFailure({ message: 'OpenApi.page takes either url or sources' }))
      })

    })

    describe('when a nonce is given', () => {

      it('should put it on both scripts', () => {
        // Given:
        const nonce = faker.string.alphanumeric(16)

        // When:
        const html = OpenApi.page({
          nonce,
          title: 'some-api',
          url: '/docs/openapi.json',
        })

        // Then:
        expect(html.match(new RegExp(`<script nonce="${ nonce }"`, 'g'))).toHaveLength(2)
      })

    })

    describe('when a script is given', () => {

      it('should load it in place of the pinned one', () => {
        // Given:
        const script = faker.internet.url()

        // When:
        const html = OpenApi.page({
          script,
          title: 'some-api',
          url: '/docs/openapi.json',
        })

        // Then:
        expect(html).toContain(`<script src="${ script }"></script>`)
      })

    })

    describe('when the title, url, script or nonce carry markup', () => {

      it('should escape them', () => {
        // When:
        const html = OpenApi.page({
          nonce: '"><b>',
          script: '/s.js?a=1&b="2"',
          title: '<script>alert(\'x\')</script>',
          url: '/docs</script><script>alert(1)</script>',
        })

        // Then:
        expect(html).toContain('<title>&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;</title>')
        expect(html).toContain('src="/s.js?a=1&amp;b=&quot;2&quot;"')
        expect(html).toContain('nonce="&quot;&gt;&lt;b&gt;"')
        expect(html).toContain('{"url":"/docs\\u003c/script>\\u003cscript>alert(1)\\u003c/script>"}')
        expect(html).not.toContain('<b>')
      })

    })

  })

})
