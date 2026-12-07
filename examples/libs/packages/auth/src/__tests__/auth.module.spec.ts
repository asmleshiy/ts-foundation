import { faker } from '@faker-js/faker'
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import {
  Catch,
  Controller,
  Get,
  INestApplication,
  Module,
} from '@nestjs/common'
import { APP_FILTER } from '@nestjs/core'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { isIssue } from '@ts-foundation/core/exceptions'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { MemoryRateStore } from '@ts-foundation/core/stores'
import type { FastifyReply } from 'fastify'
import request from 'supertest'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest'

import type { AuthCaller, AuthPrincipal } from '..'
import {
  Auth,
  AuthCallerKind,
  AuthModule,
  AuthRole,
  isRoleAbove,
  isRoleAtLeast,
} from '..'
import {
  API_KEY_HEADER,
  API_KEY_VERIFY_SERVICE,
  ApiKeyStrategyProvider,
} from '../features/api-key'
import type { ApiKeyVerifyService } from '../features/api-key'
import {
  SESSION_ACCESS_PREFIX,
  SESSION_HEADER,
  SESSION_REFRESH_PREFIX,
  SESSION_VERIFY_SERVICE,
  SessionStrategyProvider,
} from '../features/session'
import type { SessionVerifyService } from '../features/session'

/**
 * The verifications a client IP gets a minute, as `ApiKeyStrategyProvider` sets them.
 */
const RATE_LIMIT = 60 as const

/**
 * Answers an issue with its own status, as the app's filter does, so the specs see 401, 403 and 429.
 */
@Catch()
class StatusFilter implements ExceptionFilter {

  catch (exception: unknown, host: ArgumentsHost): void {
    const status = isIssue(exception) ? exception.http_status : 500
    const name = isIssue(exception) ? exception.name : undefined

    void host
      .switchToHttp()
      .getResponse<FastifyReply>()
      .status(status)
      .send({
        name,
        status,
      })
  }

}

@Controller('probe')
class ProbeController {

  @Get('open')
  open (): string {
    return 'open'
  }

  @Get('careless')
  careless (
    @Auth.Caller() caller: AuthCaller,
  ): AuthCaller {
    return caller
  }

  @Auth.Role(AuthRole.Editor)
  @Get('editor')
  editor (
    @Auth.Caller() caller: AuthCaller,
  ): AuthCaller {
    return caller
  }

}

@Auth.Role(AuthRole.Admin)
@Controller('admin')
class AdminController {

  @Get()
  admin (): string {
    return 'admin'
  }

  @Auth.Role(AuthRole.Viewer)
  @Get('viewer')
  viewer (): string {
    return 'viewer'
  }

}

const principalOf = (role: AuthRole): AuthPrincipal => ({
  id: faker.string.uuid(),
  name: faker.lorem.word(),
  role,
})

const principals = new Map<string, AuthPrincipal>()

@Module({
  exports: [API_KEY_VERIFY_SERVICE, SESSION_VERIFY_SERVICE],
  providers: [
    {
      provide: API_KEY_VERIFY_SERVICE,
      useValue: { verify: async ({ key }) => principals.get(key) } satisfies ApiKeyVerifyService,
    },
    {
      provide: SESSION_VERIFY_SERVICE,
      useValue: { verify: async ({ token }) => principals.get(token) } satisfies SessionVerifyService,
    },
  ],
})
class VerifyServiceModule {}

describe(AuthModule, () => {

  let sut: INestApplication

  let url: string
  let editorKey: string
  let viewerKey: string
  let editorToken: string

  const get = (path: string, key?: string): request.Test => {
    const call = request(url)
      .get(path)
      .set('x-forwarded-for', faker.internet.ipv4())

    return key === undefined ? call : call.set(API_KEY_HEADER, key)
  }

  const getAsBearer = (path: string, token: string): request.Test => request(url)
    .get(path)
    .set('x-forwarded-for', faker.internet.ipv4())
    .set(SESSION_HEADER, `Bearer ${ token }`)

  beforeAll(async () => {
    TsFoundation.setStore({ rate: new MemoryRateStore() })
    editorKey = faker.string.alphanumeric(32)
    viewerKey = faker.string.alphanumeric(32)
    editorToken = `${ SESSION_ACCESS_PREFIX }${ faker.string.alphanumeric(43) }`
    principals.set(editorKey, principalOf(AuthRole.Editor))
    principals.set(viewerKey, principalOf(AuthRole.Viewer))
    principals.set(editorToken, principalOf(AuthRole.Editor))

    const moduleRef = await Test
      .createTestingModule({
        controllers: [AdminController, ProbeController],
        imports: [
          AuthModule.forRoot({
            imports: [VerifyServiceModule],
            strategies: [ApiKeyStrategyProvider, SessionStrategyProvider],
          }),
        ],
        providers: [{
          provide: APP_FILTER,
          useClass: StatusFilter,
        }],
      })
      .compile()

    sut = moduleRef.createNestApplication(new FastifyAdapter({ trustProxy: true }))
    await sut.listen(0, '127.0.0.1')
    url = await sut.getUrl()
  })

  afterAll(async () => {
    await sut.close()
    TsFoundation.reset()
  })

  describe('happy path', () => {

    describe('when a route names no role', () => {

      it('should answer without a key', async () => {
        await expect(get('/probe/open')).resolves.toHaveProperty('status', 200)
      })

    })

    describe('when the caller holds the role of the route', () => {

      it('should hand a key\'s caller to the route as an API key', async () => {
        // When:
        const response = await get('/probe/editor', editorKey)

        // Then:
        expect(response.status).toBe(200)
        expect(response.body).toEqual({
          ...principals.get(editorKey),
          kind: AuthCallerKind.ApiKey,
        })
      })

      it('should hand a bearer\'s caller to the route as a session', async () => {
        // When:
        const response = await getAsBearer('/probe/editor', editorToken)

        // Then:
        expect(response.status).toBe(200)
        expect(response.body).toEqual({
          ...principals.get(editorToken),
          kind: AuthCallerKind.Session,
        })
      })

    })

    describe('when a handler names a role below its controller\'s', () => {

      it('should take the handler\'s', async () => {
        await expect(get('/admin/viewer', viewerKey)).resolves.toHaveProperty('status', 200)
      })

    })

  })

  describe('edge cases', () => {

    describe('when a request carries both a key and a bearer', () => {

      it('should ask the first strategy of the list, the key\'s', async () => {
        // When: the key is a viewer's, the bearer an editor's
        const response = await getAsBearer('/probe/editor', editorToken).set(API_KEY_HEADER, viewerKey)

        // Then:
        expect(response.status).toBe(403)
      })

    })

    describe('when one client IP asks for more verifications than the limit', () => {

      it('should answer 429 over the limit and keep other IPs apart', async () => {
        // Given: one IP spends its verifications
        const ip = faker.internet.ipv4()
        const call = (): request.Test => request(url)
          .get('/probe/editor')
          .set('x-forwarded-for', ip)
          .set(API_KEY_HEADER, editorKey)

        await Promise.all(Array.from({ length: RATE_LIMIT }, () => call()))

        // When:
        const response = await call()

        // Then:
        expect(response.status).toBe(429)
        await expect(get('/probe/editor', editorKey)).resolves.toHaveProperty('status', 200)
      })

    })

  })

  describe('error paths', () => {

    describe('when a route without a role asks for its caller', () => {

      it('should fail with TypeFailure, a mistake of the route', async () => {
        // When:
        const response = await get('/probe/careless')

        // Then:
        expect(response.body).toEqual({
          name: 'TypeFailure',
          status: 500,
        })
      })

    })

    describe('when a route names a role', () => {

      it.each<[string, () => string | undefined, number]>([
        ['no credential', () => undefined, 401],
        ['an unknown key', () => faker.string.alphanumeric(32), 401],
        ['a key of a lower role', () => viewerKey, 403],
      ])('should refuse %s', async (_name, keyOf, status) => {
        await expect(get('/probe/editor', keyOf())).resolves.toHaveProperty('status', status)
      })

      it.each<[string, () => string]>([
        ['an unknown access token', () => `${ SESSION_ACCESS_PREFIX }${ faker.string.alphanumeric(43) }`],
        ['a refresh token', () => `${ SESSION_REFRESH_PREFIX }${ faker.string.alphanumeric(43) }`],
      ])('should refuse a bearer of %s with 401', async (_name, tokenOf) => {
        await expect(getAsBearer('/probe/editor', tokenOf())).resolves.toHaveProperty('status', 401)
      })

      it('should refuse a credential of another scheme with 401', async () => {
        // When:
        const response = await request(url)
          .get('/probe/editor')
          .set(SESSION_HEADER, `Basic ${ faker.string.alphanumeric(16) }`)

        // Then:
        expect(response.status).toBe(401)
      })

      it('should refuse the role of a controller to a lower caller', async () => {
        await expect(get('/admin', editorKey)).resolves.toHaveProperty('status', 403)
      })

    })

  })

})

describe('the roles', () => {

  it.each<[AuthRole, AuthRole, boolean, boolean]>([
    [AuthRole.Owner, AuthRole.Admin, true, true],
    [AuthRole.Admin, AuthRole.Editor, true, true],
    [AuthRole.Editor, AuthRole.Viewer, true, true],
    [AuthRole.Editor, AuthRole.Editor, false, true],
    [AuthRole.Viewer, AuthRole.Owner, false, false],
  ])('should rank %s against %s: above %s, at least %s', (role, other, above, atLeast) => {
    expect([isRoleAbove(role, other), isRoleAtLeast(role, other)]).toEqual([above, atLeast])
  })

})
