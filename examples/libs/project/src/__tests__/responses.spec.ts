import { faker } from '@faker-js/faker'
import {
  Body,
  Controller,
  createParamDecorator,
  Get,
  HttpException,
  ImATeapotException,
  INestApplication,
  Logger,
  Module,
  Param,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common'
import { Config } from '@ts-foundation/config'
import { Method } from '@ts-foundation/core/decorators'
import {
  ConflictFailure,
  IssueCode,
  IssueInstance,
  NotFoundFailure,
  ValidationFailure,
} from '@ts-foundation/core/exceptions'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { Field, FieldAlias } from '@ts-foundation/schema'
import request from 'supertest'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { Project, SERVER_ISSUES_LOGGING } from '..'

const pinoDebug = vi.hoisted(() => vi.fn())
const pinoError = vi.hoisted(() => vi.fn())

vi.mock('pino', async original => ({
  ...await original<typeof import('pino')>(),
  pino: () => ({
    debug: pinoDebug,
    error: pinoError,
    flush: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  }),
}))

const SECRET_MESSAGE = 'some secret detail'

class SomeBody {

  @Field.Email()
  email: string

  @Field.Int({ min: 1 })
  count: number

}

class SomeQuery {

  @Field.Int()
  page: number

}

class SomeParams {

  @Field.Uuid()
  id: string

}

class SomeItem {

  @Field.String({ min: 3 })
  name: string

}

class SomeAccount {

  @Field.String({ alias: FieldAlias.CamelCase })
  account_id: string

  @Field.Date({ alias: FieldAlias.CamelCase })
  created_at: Date

}

class SomeToken {

  @Field.String({ secret: true })
  value: string

}

class SomeProfile {

  @Field.String()
  name: string

  @Field.String({ secret: true })
  password: string

  @Field.String({ hidden: true })
  internal: string

  @Field.Object({ of: SomeToken })
  token: SomeToken

}

const someProfile = (): SomeProfile => Object.assign(new SomeProfile(), {
  internal: 'some internal',
  name: 'some name',
  password: 'some password',
  token: Object.assign(new SomeToken(), { value: 'some token' }),
})

const someAccount = (): SomeAccount => Object.assign(new SomeAccount(), {
  account_id: 'some-account',
  created_at: new Date('2026-01-02T03:04:05.000Z'),
})

const Unchecked = createParamDecorator((): object => ({ email: 'not-an-email' }))

@Controller('echo')
class EchoController {

  @Get('data')
  data (): object {
    return { value: 'some value' }
  }

  @Get('empty')
  empty (): void {
    return undefined
  }

  @Get('account')
  account (): SomeAccount {
    return someAccount()
  }

  @Get('accounts')
  accounts (): SomeAccount[] {
    return [someAccount(), someAccount()]
  }

  @Get('profile')
  profile (): SomeProfile {
    return someProfile()
  }

  @Get('file')
  file (): StreamableFile {
    return new StreamableFile(Buffer.from('some file'))
  }

}

@Controller('fail')
class FailController {

  @Get('failure')
  failure (): never {
    throw new NotFoundFailure({
      message: 'Some record is not found',
      method: 'find',
      sender: 'SomeRepository',
    })
  }

  @Get('not-found')
  notFound (): never {
    throw new NotFoundFailure({ message: 'Some record is missing' })
  }

  @Get('exists')
  exists (): never {
    throw new ConflictFailure({ message: 'Some record exists' })
  }

  @Get('issue')
  issue (): never {
    throw new IssueInstance({ message: SECRET_MESSAGE })
  }

  @Get('success-status')
  successStatus (): never {
    throw new IssueInstance({
      http_status: 200,
      message: 'Some issue',
    })
  }

  @Get('validation')
  validation (): never {
    throw new ValidationFailure({
      args: {
        issues: [{
          code: 'invalid_type',
          message: 'Some issue',
          path: 'key',
        }],
      },
    })
  }

  @Get('teapot')
  teapot (): never {
    throw new ImATeapotException()
  }

  @Get('http/:status')
  http (
    @Param('status') status: string,
  ): never {
    throw new HttpException('Some HTTP failure', Number(status))
  }

  @Get('unknown')
  unknown (): never {
    throw new Error(SECRET_MESSAGE)
  }

  @Get('reported')
  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: () => ({ route: 'reported' }),
    },
  })
  reported (): never {
    throw new Error(SECRET_MESSAGE)
  }

  @Get('reported-client')
  @Method.TryCatch({ logging: SERVER_ISSUES_LOGGING })
  reportedClient (): never {
    throw new NotFoundFailure({ message: 'Some record is missing' })
  }

}

@Controller('dto')
class DtoController {

  @Post('body')
  body (
    @Body() body: SomeBody,
  ): object {
    return {
      body,
      is_instance: body instanceof SomeBody,
    }
  }

  @Post('account')
  account (
    @Body() account: SomeAccount,
  ): SomeAccount {
    return account
  }

  @Post('item')
  item (
    @Body('item') item: SomeItem,
  ): SomeItem {
    return item
  }

  @Get('query')
  query (
    @Query() query: SomeQuery,
  ): SomeQuery {
    return query
  }

  @Get('params/:id')
  params (
    @Param() params: SomeParams,
  ): SomeParams {
    return params
  }

  @Get('raw/:id')
  raw (
    @Param('id') id: string,
  ): string {
    return id
  }

  @Get('unchecked')
  unchecked (
    @Unchecked() unchecked: SomeBody,
  ): SomeBody {
    return unchecked
  }

}

@Module({
  controllers: [DtoController, EchoController, FailController],
})
class SomeModule {}

const boot = async (env: string): Promise<INestApplication> => {
  Config.reset()
  vi.stubEnv('PROJECT_NAME', 'some-project')
  vi.stubEnv('PROJECT_ENV', env)
  vi.stubEnv('PROJECT_PORT', '0')

  return Project.bootstrap({ module: SomeModule })
}

describe('Project responses', () => {

  beforeAll(() => {
    Logger.overrideLogger(false)
  })

  beforeEach(() => {
    pinoDebug.mockReset()
    pinoError.mockReset()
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

    afterEach(vi.clearAllMocks)

    describe('happy path', () => {

      describe('when a route returns a value', () => {

        it('should answer it as data with the request id and a timestamp', async () => {
          // Given:
          const request_id = faker.string.uuid()
          const before = Date.now()

          // When:
          const response = await request(url)
            .get('/echo/data')
            .set('x-request-id', request_id)

          // Then:
          expect(response.status).toBe(200)
          expect(response.body).toEqual({
            data: { value: 'some value' },
            request_id,
            timestamp: expect.any(Number),
          })
          expect(response.body.timestamp).toBeGreaterThanOrEqual(before)
        })

        it('should make a request id when the request carries none', async () => {
          // When:
          const response = await request(url).get('/echo/data')

          // Then:
          expect(response.body.request_id).toEqual(expect.any(String))
        })

      })

      describe('when a route returns an instance of a Field class', () => {

        it('should answer it under its aliases', async () => {
          // When:
          const response = await request(url).get('/echo/account')

          // Then:
          expect(response.body.data).toEqual({
            accountId: 'some-account',
            createdAt: '2026-01-02T03:04:05.000Z',
          })
        })

        it('should answer every instance of an array under its aliases', async () => {
          // When:
          const response = await request(url).get('/echo/accounts')

          // Then:
          expect(response.body.data).toEqual([
            {
              accountId: 'some-account',
              createdAt: '2026-01-02T03:04:05.000Z',
            },
            {
              accountId: 'some-account',
              createdAt: '2026-01-02T03:04:05.000Z',
            },
          ])
        })

        it('should read a request and write the response with one class', async () => {
          // Given:
          const body = {
            accountId: 'some-account',
            createdAt: '2026-01-02T03:04:05.000Z',
          }

          // When:
          const response = await request(url)
            .post('/dto/account')
            .send(body)

          // Then:
          expect(response.body.data).toEqual(body)
        })

      })

      describe('when a route returns secret and hidden fields', () => {

        it('should mask the secrets and leave the hidden fields out, at any depth', async () => {
          // When:
          const response = await request(url).get('/echo/profile')

          // Then:
          expect(response.body.data).toEqual({
            name: 'some name',
            password: '********',
            token: { value: '********' },
          })
        })

      })

      describe('when a route takes a Field class', () => {

        it('should hand it the parsed instance without undeclared keys', async () => {
          // Given:
          const email = faker.internet.email()

          // When:
          const response = await request(url)
            .post('/dto/body')
            .send({
              count: 2,
              email,
              extra: 'some extra',
            })

          // Then:
          expect(response.body.data).toEqual({
            body: {
              count: 2,
              email,
            },
            is_instance: true,
          })
        })

        it('should coerce the query\'s strings', async () => {
          // When:
          const response = await request(url).get('/dto/query?page=2')

          // Then:
          expect(response.body.data).toEqual({ page: 2 })
        })

        it('should check the route params', async () => {
          // Given:
          const id = faker.string.uuid()

          // When:
          const response = await request(url).get(`/dto/params/${ id }`)

          // Then:
          expect(response.body.data).toEqual({ id })
        })

      })

    })

    describe('edge cases', () => {

      describe('when a route returns nothing', () => {

        it('should answer without data', async () => {
          // When:
          const response = await request(url).get('/echo/empty')

          // Then:
          expect(response.body).toEqual({
            request_id: expect.any(String),
            timestamp: expect.any(Number),
          })
        })

      })

      describe('when a route returns a file', () => {

        it('should send the file as is', async () => {
          // When:
          const response = await request(url)
            .get('/echo/file')
            .responseType('blob')

          // Then:
          expect(String(response.body)).toBe('some file')
        })

      })

      describe('when a route takes no Field class', () => {

        it('should hand a param its raw value', async () => {
          // Given:
          const id = faker.string.alphanumeric(8)

          // When:
          const response = await request(url).get(`/dto/raw/${ id }`)

          // Then:
          expect(response.body.data).toBe(id)
        })

        it('should not check a custom decorator\'s value', async () => {
          // When:
          const response = await request(url).get('/dto/unchecked')

          // Then:
          expect(response.body.data).toEqual({ email: 'not-an-email' })
        })

      })

    })

    describe('error paths', () => {

      describe('when a route throws a library failure', () => {

        it('should answer its status, code and message', async () => {
          // Given:
          const request_id = faker.string.uuid()

          // When:
          const response = await request(url)
            .get('/fail/failure')
            .set('x-request-id', request_id)

          // Then:
          expect(response.status).toBe(404)
          expect(response.body).toEqual({
            error: {
              code: '2.4',
              message: 'Some record is not found',
            },
            request_id,
            timestamp: expect.any(Number),
          })
        })

        it('should log a client error at debug with the failure\'s sender and method', async () => {
          // When:
          await request(url).get('/fail/failure')

          // Then:
          expect(pinoDebug).toHaveBeenCalledWith(expect.objectContaining({
            args: expect.objectContaining({
              http_status: 404,
              url: 'GET /fail/failure',
            }),
            code: '2.4',
            method: 'find',
            sender: 'SomeRepository',
          }))
          expect(pinoError).not.toHaveBeenCalled()
        })

        it('should log a client error without its stack', async () => {
          // When:
          await request(url).get('/fail/failure')

          // Then:
          expect(pinoDebug).toHaveBeenCalledWith(expect.not.objectContaining({ stack: expect.any(String) }))
        })

      })

      describe('when a route throws an issue without a status', () => {

        it('should answer 500 with its code and message', async () => {
          // When:
          const response = await request(url).get('/fail/issue')

          // Then:
          expect(response.status).toBe(500)
          expect(response.body.error).toEqual({
            code: '1.0',
            message: SECRET_MESSAGE,
          })
        })

      })

      describe('when a route throws an issue with a status that is no error', () => {

        it('should answer 500', async () => {
          // When:
          const response = await request(url).get('/fail/success-status')

          // Then:
          expect(response.status).toBe(500)
        })

      })

      describe('when a route throws a ValidationFailure', () => {

        it('should answer 400 with its own code', async () => {
          // When:
          const response = await request(url).get('/fail/validation')

          // Then:
          expect(response.status).toBe(400)
          expect(response.body.error.code).toBe(IssueCode.Validation)
        })

        it('should answer its issues', async () => {
          // When:
          const response = await request(url).get('/fail/validation')

          // Then:
          expect(response.body.error.issues).toEqual([{
            code: 'invalid_type',
            message: 'Some issue',
            path: 'key',
          }])
        })

      })

      describe('when a route throws a generic failure meaning the client\'s request', () => {

        it.each([
          ['/fail/not-found', 404, IssueCode.NotFound, 'Some record is missing'],
          ['/fail/exists', 409, IssueCode.Conflict, 'Some record exists'],
        ])('should answer %s with %i and the failure\'s own code', async (path, status, code, message) => {
          const response = await request(url).get(path)

          expect(response.status).toBe(status)
          expect(response.body.error).toEqual({
            code,
            message,
          })
        })

        it('should log it at debug', async () => {
          // When:
          await request(url).get('/fail/not-found')

          // Then:
          expect(pinoDebug).toHaveBeenCalledWith(expect.objectContaining({ code: IssueCode.NotFound }))
          expect(pinoError).not.toHaveBeenCalled()
        })

      })

      describe('when a route throws an HttpException', () => {

        it('should answer its status with the library\'s code for it', async () => {
          // When:
          const response = await request(url).get('/missing')

          // Then:
          expect(response.status).toBe(404)
          expect(response.body.error.code).toBe(IssueCode.NotFound)
        })

        it.each([
          [401, IssueCode.Unauthorized],
          [403, IssueCode.Forbidden],
          [409, IssueCode.Conflict],
          [429, IssueCode.OperationThrottled],
          [503, IssueCode.Runtime],
        ])('should answer %i with the code %s', async (status, code) => {
          // When:
          const response = await request(url).get(`/fail/http/${ status }`)

          // Then:
          expect(response.status).toBe(status)
          expect(response.body.error.code).toBe(code)
        })

        it('should answer the Validation code for a client error the library has no class for', async () => {
          // When:
          const response = await request(url).get('/fail/teapot')

          // Then:
          expect(response.status).toBe(418)
          expect(response.body.error.code).toBe(IssueCode.Validation)
        })

      })

      describe('when Fastify rejects the body', () => {

        it('should answer its status', async () => {
          // When:
          const response = await request(url)
            .post('/dto/body')
            .set('content-type', 'application/json')
            .send('{ bad')

          // Then:
          expect(response.status).toBe(400)
          expect(response.body.error.code).toBe(IssueCode.Validation)
        })

        it('should answer 415 to a body of an unsupported type', async () => {
          // When:
          const response = await request(url)
            .post('/dto/body')
            .set('content-type', 'application/xml')
            .send('<some />')

          // Then:
          expect(response.status).toBe(415)
          expect(response.body.error.code).toBe(IssueCode.Validation)
        })

      })

      describe('when a route throws an unknown error', () => {

        it('should answer 500 with its message', async () => {
          // When:
          const response = await request(url).get('/fail/unknown')

          // Then:
          expect(response.status).toBe(500)
          expect(response.body.error).toEqual({
            code: IssueCode.Runtime,
            message: SECRET_MESSAGE,
          })
        })

        it('should log it at error with its stack', async () => {
          // When:
          await request(url).get('/fail/unknown')

          // Then:
          expect(pinoError).toHaveBeenCalledWith(expect.objectContaining({
            code: IssueCode.Runtime,
            message: SECRET_MESSAGE,
            sender: 'ExceptionsFilter',
            stack: expect.stringContaining(SECRET_MESSAGE),
          }))
        })

      })

      describe('when TryCatch reports a route\'s server error', () => {

        it('should answer 500', async () => {
          // When:
          const response = await request(url).get('/fail/reported')

          // Then:
          expect(response.status).toBe(500)
        })

        it('should log it once, from TryCatch with its args', async () => {
          // When:
          await request(url).get('/fail/reported')

          // Then:
          expect(pinoError).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
            args: { route: 'reported' },
            method: 'reported',
            sender: 'FailController',
          }))
        })

      })

      describe('when TryCatch leaves a route\'s client error unreported', () => {

        it('should log it at debug from ExceptionsFilter', async () => {
          // When:
          await request(url).get('/fail/reported-client')

          // Then:
          expect(pinoError).not.toHaveBeenCalled()
          expect(pinoDebug).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ sender: 'ExceptionsFilter' }))
        })

      })

      describe('when a route\'s input is invalid', () => {

        it('should answer 400 with every issue led by where the value came from', async () => {
          // When:
          const response = await request(url)
            .post('/dto/body')
            .send({
              count: 0,
              email: 'not-an-email',
            })

          // Then:
          expect(response.status).toBe(400)
          expect(response.body.error).toEqual({
            code: IssueCode.Validation,
            issues: [
              expect.objectContaining({ path: 'body.email' }),
              expect.objectContaining({ path: 'body.count' }),
            ],
            message: 'SomeBody is invalid',
          })
        })

        it('should lead the path with the decorator\'s key', async () => {
          // When:
          const response = await request(url)
            .post('/dto/item')
            .send({ item: { name: 'a' } })

          // Then:
          expect(response.body.error.issues).toEqual([expect.objectContaining({ path: 'body.item.name' })])
        })

        it('should check the query', async () => {
          // When:
          const response = await request(url).get('/dto/query?page=some')

          // Then:
          expect(response.body.error.issues).toEqual([expect.objectContaining({ path: 'query.page' })])
        })

        it('should check the route params', async () => {
          // When:
          const response = await request(url).get('/dto/params/not-a-uuid')

          // Then:
          expect(response.body.error.issues).toEqual([expect.objectContaining({ path: 'param.id' })])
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

    describe('when a route throws a server error', () => {

      it('should answer its code with a generic message', async () => {
        // When:
        const response = await request(url).get('/fail/unknown')

        // Then:
        expect(response.status).toBe(500)
        expect(response.body.error).toEqual({
          code: IssueCode.Runtime,
          message: 'Internal server error',
        })
      })

      it('should log its own message', async () => {
        // When:
        await request(url).get('/fail/unknown')

        // Then:
        expect(pinoError).toHaveBeenCalledWith(expect.objectContaining({ message: SECRET_MESSAGE }))
      })

    })

    describe('when a route\'s input is invalid', () => {

      it('should answer its code and message without the issues', async () => {
        // When:
        const response = await request(url)
          .post('/dto/body')
          .send({ email: 'not-an-email' })

        // Then:
        expect(response.status).toBe(400)
        expect(response.body.error).toEqual({
          code: IssueCode.Validation,
          message: 'SomeBody is invalid',
        })
      })

    })

  })

})
