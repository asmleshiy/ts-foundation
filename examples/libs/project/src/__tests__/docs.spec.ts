import {
  All,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  INestApplication,
  Logger,
  Module,
  Param,
  Post,
  Query,
  Version,
} from '@nestjs/common'
import { Docs } from '@packages/docs'
import { Config } from '@ts-foundation/config'
import { IssueCode } from '@ts-foundation/core/exceptions'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { Field } from '@ts-foundation/schema'
import request from 'supertest'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { Project } from '..'

vi.mock('pino', async original => ({
  ...await original<typeof import('pino')>(),
  pino: () => ({
    debug: vi.fn(),
    error: vi.fn(),
    flush: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  }),
}))

class SomeAccountBody {

  @Field.String({ min: 1 })
  name: string

}

class SomeAccount {

  @Field.Uuid()
  id: string

}

class SomeAccountParams {

  @Field.Uuid()
  id: string

}

class SomeAccountsQuery {

  @Field.Int({ optional: true })
  page?: number

}

@Controller('some')
class SomeController {

  @Docs.Route({
    response: SomeAccount,
    summary: 'Create an account',
  })
  @Post('accounts')
  create (
    @Body() body: SomeAccountBody,
  ): SomeAccountBody {
    return body
  }

  @Docs.Route({ response: [SomeAccount] })
  @Get('accounts')
  list (
    @Query() query: SomeAccountsQuery,
  ): SomeAccountsQuery {
    return query
  }

  @Docs.Route({
    errors: { 404: 'No such account' },
    response: SomeAccount,
  })
  @Get('accounts/:id')
  find (
    @Param() params: SomeAccountParams,
  ): SomeAccountParams {
    return params
  }

  @Docs.Route({
    body_media_type: 'application/x-www-form-urlencoded',
    responses: {
      201: {
        headers: {
          'content-disposition': {
            required: true,
            schema: { type: 'string' },
          },
        },
        media_type: 'text/csv',
        schema: { type: 'string' },
      },
    },
  })
  @Post('accounts/export')
  export (
    @Body() body: SomeAccountBody,
  ): string {
    return body.name
  }

  @Version('2')
  @Get('accounts')
  listTwo (): void {
    return undefined
  }

  @HttpCode(204)
  @Delete('accounts/:id')
  remove (
    @Param('id') id: string,
  ): string {
    return id
  }

  @Docs.Exclude()
  @Get('hidden')
  hidden (): void {
    return undefined
  }

  @All('any')
  any (): void {
    return undefined
  }

}

@Docs.Exclude()
@Controller('excluded')
class ExcludedController {

  @Get()
  excluded (): void {
    return undefined
  }

}

@Module({
  controllers: [ExcludedController, SomeController],
})
class SomeModule {}

const boot = async (env: string): Promise<INestApplication> => {
  Config.reset()
  vi.stubEnv('PROJECT_NAME', 'some-project')
  vi.stubEnv('PROJECT_ENV', env)
  vi.stubEnv('PROJECT_PORT', '0')
  vi.stubEnv('PROJECT_VERSION', '1.2.3')

  return Project.bootstrap({ module: SomeModule })
}

const envelopeOf = (data: object): object => ({
  properties: {
    data,
    request_id: { type: 'string' },
    timestamp: {
      description: 'Milliseconds since the epoch',
      type: 'integer',
    },
  },
  required: ['request_id', 'timestamp'],
  type: 'object',
})

describe('Project docs', () => {

  beforeAll(() => {
    Logger.overrideLogger(false)
  })

  afterAll(() => {
    vi.unstubAllEnvs()
    Config.reset()
    TsFoundation.reset()
  })

  describe('when the app runs outside production', () => {

    let sut: INestApplication

    let url: string

    beforeAll(async () => {
      sut = await boot('dev')
      url = await sut.getUrl()
    })

    afterAll(async () => {
      await sut.close()
    })

    describe('happy path', () => {

      describe('when the document is requested', () => {

        it('should answer it as is, named and versioned after the project', async () => {
          // When:
          const response = await request(url).get('/docs/openapi.json')

          // Then:
          expect(response.status).toBe(200)
          expect(response.body).toEqual(expect.objectContaining({
            info: {
              title: 'some-project',
              version: '1.2.3',
            },
            openapi: '3.1.1',
          }))
        })

        it('should document the routes of every controller but those left out', async () => {
          // When:
          const response = await request(url).get('/docs/openapi.json')

          // Then:
          expect(response.body.paths).toEqual({
            '/health': { get: expect.any(Object) },
            '/some/accounts': {
              get: expect.any(Object),
              post: expect.any(Object),
            },
            '/some/accounts/export': { post: expect.any(Object) },
            '/some/accounts/{id}': {
              delete: expect.any(Object),
              get: expect.any(Object),
            },
          })
        })

        it('should document a body class with the operation said of the route', async () => {
          // When:
          const response = await request(url).get('/docs/openapi.json')

          // Then:
          const operation = response.body.paths['/some/accounts'].post

          expect(operation.summary).toBe('Create an account')
          expect(operation.tags).toEqual(['some'])
          expect(operation.requestBody).toEqual({
            content: { 'application/json': { schema: { $ref: '#/components/schemas/SomeAccountBody' } } },
            required: true,
          })
        })

        it('should answer a POST route with 201 in the envelope', async () => {
          // When:
          const response = await request(url).get('/docs/openapi.json')

          // Then:
          expect(response.body.paths['/some/accounts'].post.responses['201']).toEqual({
            content: {
              'application/json': { schema: envelopeOf({ $ref: '#/components/schemas/SomeAccount' }) },
            },
            description: 'Created',
          })
        })

        it('should document a list response and the query', async () => {
          // When:
          const response = await request(url).get('/docs/openapi.json')

          // Then:
          const operation = response.body.paths['/some/accounts'].get

          expect(operation.parameters).toEqual([
            {
              in: 'query',
              name: 'page',
              schema: expect.objectContaining({ type: 'integer' }),
            },
          ])
          expect(operation.responses['200'].content['application/json'].schema).toEqual(envelopeOf({
            items: { $ref: '#/components/schemas/SomeAccount' },
            type: 'array',
          }))
        })

        it('should document the params class and every response given', async () => {
          // When:
          const response = await request(url).get('/docs/openapi.json')

          // Then:
          const operation = response.body.paths['/some/accounts/{id}'].get

          expect(operation.parameters).toEqual([
            {
              in: 'path',
              name: 'id',
              required: true,
              schema: expect.objectContaining({ format: 'uuid' }),
            },
          ])
          expect(Object.keys(operation.responses)).toEqual(['200', '400', '404', '500'])
          expect(operation.responses['404']).toEqual({
            content: {
              'application/json': {
                schema: expect.objectContaining({
                  properties: expect.objectContaining({ error: expect.objectContaining({ required: ['code', 'message'] }) }),
                  required: ['error', 'request_id', 'timestamp'],
                }),
              },
            },
            description: 'No such account',
          })
        })

        it('should document a route\'s media types and headers, the envelope left out', async () => {
          // When:
          const response = await request(url).get('/docs/openapi.json')

          // Then:
          const operation = response.body.paths['/some/accounts/export'].post

          expect(Object.keys(operation.requestBody.content)).toEqual(['application/x-www-form-urlencoded'])
          expect(operation.responses['201']).toEqual({
            content: { 'text/csv': { schema: { type: 'string' } } },
            description: 'Created',
            headers: {
              'content-disposition': {
                required: true,
                schema: { type: 'string' },
              },
            },
          })
        })

        it('should answer an undocumented route\'s status with any data', async () => {
          // When:
          const response = await request(url).get('/docs/openapi.json')

          // Then:
          const operation = response.body.paths['/some/accounts/{id}'].delete

          expect(operation.parameters).toEqual([
            {
              in: 'path',
              name: 'id',
              required: true,
              schema: { type: 'string' },
            },
          ])
          expect(operation.responses['204'].content['application/json'].schema).toEqual(envelopeOf({}))
        })

        it('should document the health check with its response class', async () => {
          // When:
          const response = await request(url).get('/docs/openapi.json')

          // Then:
          const operation = response.body.paths['/health'].get

          expect(operation.summary).toBe('Whether the app is up')
          expect(operation.responses['200'].content['application/json'].schema).toEqual(envelopeOf({
            $ref: '#/components/schemas/HealthResponseDto',
          }))
          expect(response.body.components.schemas.HealthResponseDto).toEqual(expect.objectContaining({
            properties: { status: expect.objectContaining({ enum: ['ok'] }) },
            required: ['status'],
          }))
        })

        it('should give every route the error responses in the envelope', async () => {
          // When:
          const response = await request(url).get('/docs/openapi.json')

          // Then:
          const { responses } = response.body.paths['/health'].get

          expect(responses['400'].description).toBe('The request is invalid')
          expect(responses['500'].content['application/json'].schema).toEqual(expect.objectContaining({
            properties: expect.objectContaining({ error: expect.objectContaining({ required: ['code', 'message'] }) }),
            required: ['error', 'request_id', 'timestamp'],
          }))
        })

      })

      describe('when a version\'s document is requested', () => {

        it('should document its routes with the project\'s version header', async () => {
          // When:
          const response = await request(url).get('/docs/openapi.json?version=2')

          // Then:
          expect(response.body.paths['/some/accounts'].get.parameters).toEqual([
            {
              in: 'header',
              name: 'x-api-version',
              required: true,
              schema: {
                const: '2',
                type: 'string',
              },
            },
          ])
        })

      })

      describe('when a version no route names is requested', () => {

        it('should answer 404', async () => {
          // When:
          const response = await request(url).get('/docs/openapi.json?version=9')

          // Then:
          expect(response.status).toBe(404)
          expect(response.body.error.code).toBe(IssueCode.NotFound)
        })

      })

      describe('when the page is requested', () => {

        it('should answer the Scalar page reading the document', async () => {
          // When:
          const response = await request(url).get('/docs')

          // Then:
          expect(response.status).toBe(200)
          expect(response.headers['content-type']).toBe('text/html; charset=utf-8')
          expect(response.text).toContain('<title>some-project</title>')
          expect(response.text).toContain('"url":"/docs/openapi.json"')
        })

        it('should allow its scripts by the nonce they carry', async () => {
          // When:
          const response = await request(url).get('/docs')

          // Then:
          const [, nonce] = (/script-src 'nonce-([^']+)'/).exec(response.headers['content-security-policy'] ?? '') ?? []

          expect(nonce).toEqual(expect.any(String))
          expect(response.text.split(`<script nonce="${ nonce }"`)).toHaveLength(3)
        })

        it('should give every page its own nonce', async () => {
          // When:
          const first = await request(url).get('/docs')
          const second = await request(url).get('/docs')

          // Then:
          expect(first.headers['content-security-policy']).not.toBe(second.headers['content-security-policy'])
        })

      })

    })

  })

  describe('when the app runs in production', () => {

    let sut: INestApplication

    let url: string

    beforeAll(async () => {
      sut = await boot('prod')
      url = await sut.getUrl()
    })

    afterAll(async () => {
      await sut.close()
    })

    it.each(['/docs', '/docs/openapi.json'])('should answer %s with 404', async path => {
      const response = await request(url).get(path)

      expect(response.status).toBe(404)
      expect(response.body.error.code).toBe(IssueCode.NotFound)
    })

  })

})
