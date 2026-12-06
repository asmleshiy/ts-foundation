import { Project } from '@examples/project'
import { faker } from '@faker-js/faker'
import { INestApplication, Logger } from '@nestjs/common'
import { AUTH_ERRORS, AuthRole } from '@packages/auth'
import { API_KEY_HEADER } from '@packages/auth/api-key'
import { SESSION_HEADER } from '@packages/auth/session'
import { RedisQueueStore } from '@ts-foundation/redis'
import request from 'supertest'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import type { ApiKeyIssued, ApiKeysService } from '../src/api-keys'
import { API_KEYS_SERVICE } from '../src/api-keys'
import { AppModule } from '../src/app/app.module'
import type { UserIssued, UsersService } from '../src/users'
import { USERS_SERVICE } from '../src/users'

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

/**
 * The verifications a client IP gets a minute, as `ApiKeyStrategyProvider` sets them.
 */
const RATE_LIMIT = 60 as const

type Created = {
  id: string
  key: string
  role: AuthRole
}

const authDatabaseUrl = (): string => {
  const url = new URL((JSON.parse(process.env.DATABASE_CONFIG_JSON ?? '{}') as { url: string }).url)

  url.pathname = '/auth'

  return url.toString()
}

describe('the API keys of auth', () => {

  let sut: INestApplication

  let url: string
  let ownerUser: UserIssued
  let ownerPassword: string
  let owner: ApiKeyIssued

  /**
   * Each call comes from an IP of its own, so the verifications of one spec never spend another's limit.
   */
  const as = (key: string | undefined, ip = faker.internet.ipv4()) => {
    const of = (call: request.Test): request.Test => {
      const sent = call.set('x-forwarded-for', ip)

      return key === undefined ? sent : sent.set(API_KEY_HEADER, key)
    }

    return {
      delete: (path: string) => of(request(url).delete(path)),
      get: (path: string) => of(request(url).get(path)),
      post: (path: string, body: object) => of(request(url)
        .post(path)
        .send(body)),
    }
  }

  const create = async (role: AuthRole, by: string = owner.key): Promise<Created> => {
    const { body } = await as(by).post('/api-keys', {
      name: faker.lorem.words(2),
      role,
    })

    return body.data as Created
  }

  beforeAll(async () => {
    Logger.overrideLogger(false)
    vi.stubEnv('PROJECT_NAME', `auth-${ faker.string.alphanumeric(8).toLowerCase() }`)
    vi.stubEnv('PROJECT_ENV', 'dev')
    vi.stubEnv('PROJECT_PORT', '0')
    vi.stubEnv('DATABASE_CONFIG_JSON', JSON.stringify({ url: authDatabaseUrl() }))

    sut = await Project.bootstrap({ module: AppModule })
    url = await sut.getUrl()
    ownerPassword = faker.internet.password({ length: 16 })
    ownerUser = await sut
      .get<UsersService>(USERS_SERVICE)
      .issue({
        email: faker.internet.email(),
        name: faker.person.fullName(),
        password: ownerPassword,
        role: AuthRole.Owner,
      })
    owner = await sut
      .get<ApiKeysService>(API_KEYS_SERVICE)
      .issue({
        name: faker.lorem.word(),
        role: AuthRole.Owner,
        user_id: ownerUser.id,
      })
  })

  afterAll(async () => {
    await sut.close()
    vi.unstubAllEnvs()
  })

  describe('happy path', () => {

    describe('when an owner creates a key', () => {

      it('should answer 201 with the key and its secret, shown this once', async () => {
        // When:
        const response = await as(owner.key).post('/api-keys', {
          name: 'ci',
          role: AuthRole.Admin,
        })

        // Then:
        expect(response.status).toBe(201)
        expect(response.body.data).toEqual({
          created_at: expect.any(String),
          id: expect.any(String),
          key: expect.stringMatching(/^ak_/),
          key_prefix: response.body.data.key.slice(0, 10),
          name: 'ci',
          role: AuthRole.Admin,
          user_id: ownerUser.id,
        })
      })

      it('should let the new key call a route of its role', async () => {
        // Given:
        const created = await create(AuthRole.Viewer)

        // When:
        const response = await as(created.key).get('/api-keys/me')

        // Then:
        expect(response.status).toBe(200)
        expect(response.body.data).toMatchObject({
          id: created.id,
          role: AuthRole.Viewer,
        })
      })

    })

    describe('when a session creates a key', () => {

      it('should make the session\'s user its owner', async () => {
        // Given:
        const { body: { data: { access_token } } } = await request(url)
          .post('/auth/login')
          .set('x-forwarded-for', faker.internet.ipv4())
          .send({
            email: ownerUser.email,
            password: ownerPassword,
          })

        // When:
        const response = await request(url)
          .post('/api-keys')
          .set('x-forwarded-for', faker.internet.ipv4())
          .set(SESSION_HEADER, `Bearer ${ access_token }`)
          .send({
            name: faker.lorem.word(),
            role: AuthRole.Viewer,
          })

        // Then:
        expect(response.status).toBe(201)
        expect(response.body.data.user_id).toBe(ownerUser.id)
      })

    })

    describe('when an admin lists the keys', () => {

      it('should answer every key, newest first, without hash or secret', async () => {
        // Given:
        const admin = await create(AuthRole.Admin)
        const first = await create(AuthRole.Viewer, admin.key)
        const second = await create(AuthRole.Viewer, admin.key)

        // When:
        const response = await as(admin.key).get('/api-keys')

        // Then:
        const ids: string[] = response.body.data.map(({ id }: { id: string }) => id)

        expect(response.status).toBe(200)
        expect(ids.indexOf(second.id)).toBeLessThan(ids.indexOf(first.id))
        expect(response.body.data[0]).not.toHaveProperty('key_hash')
        expect(response.body.data[0]).not.toHaveProperty('key')
      })

    })

    describe('when an owner revokes a key', () => {

      it('should refuse the key at once, though its verification was cached', async () => {
        // Given: the key was verified, so its verification is cached
        const created = await create(AuthRole.Editor)

        await as(created.key).get('/api-keys/me')

        // When:
        const revoked = await as(owner.key).delete(`/api-keys/${ created.id }`)

        // Then:
        expect(revoked.status).toBe(200)
        expect(revoked.body.data.revoked_at).toEqual(expect.any(String))
        await expect(as(created.key).get('/api-keys/me')).resolves.toHaveProperty('status', 401)
      })

      it('should keep the first revoked_at when revoked twice', async () => {
        // Given:
        const created = await create(AuthRole.Editor)
        const first = await as(owner.key).delete(`/api-keys/${ created.id }`)

        // When:
        const second = await as(owner.key).delete(`/api-keys/${ created.id }`)

        // Then:
        expect(second.body.data.revoked_at).toBe(first.body.data.revoked_at)
      })

    })

  })

  describe('edge cases', () => {

    describe('when a key is used', () => {

      it('should write last_used_at in a batch, a few seconds later', async () => {
        // Given:
        const created = await create(AuthRole.Viewer)

        // When:
        await as(created.key).get('/api-keys/me')

        // Then:
        await vi.waitFor(async () => {
          const { body } = await as(created.key).get('/api-keys/me')

          expect(body.data.last_used_at).toEqual(expect.any(String))
        }, {
          interval: 500,
          timeout: 12_000,
        })
      }, 15_000)

    })

    describe('when one key is verified again and again', () => {

      it('should queue its use once per process every 5 seconds, not once per request', async () => {
        // Given:
        const created = await create(AuthRole.Viewer)
        const push = vi.spyOn(RedisQueueStore.prototype, 'push')
        const pushesOf = (): number => push.mock.calls
          .filter(([{ values }]) => values.some(value => value.includes(created.id)))
          .length

        // When:
        await as(created.key).get('/api-keys/me')
        await as(created.key).get('/api-keys/me')
        await as(created.key).get('/api-keys/me')

        // Then:
        await vi.waitFor(() => expect(pushesOf()).toBeGreaterThan(0))
        expect(pushesOf()).toBe(1)
        push.mockRestore()
      })

    })

    describe('when one client IP verifies more keys than the limit', () => {

      it('should answer 429 over the limit', async () => {
        // Given: one IP spends its verifications
        const ip = faker.internet.ipv4()

        await Promise.all(Array.from({ length: RATE_LIMIT }, () => as(owner.key, ip).get('/api-keys/me')))

        // When:
        const response = await as(owner.key, ip).get('/api-keys/me')

        // Then:
        expect(response.status).toBe(429)
      })

    })

  })

  describe('when the docs are read', () => {

    it('should list the guard\'s errors on a route that names a role', async () => {
      // When:
      const response = await request(url).get('/docs/openapi.json')

      // Then:
      const { responses } = response.body.paths['/api-keys/me'].get

      expect(responses['401'].description).toBe(AUTH_ERRORS[401])
      expect(responses['429'].description).toBe(AUTH_ERRORS[429])
    })

  })

  describe('error paths', () => {

    describe('when a route names a role', () => {

      it.each<[string, () => string | undefined]>([
        ['no key', () => undefined],
        ['an unknown key', () => `ak_${ faker.string.alphanumeric(43) }`],
      ])('should answer 401 for %s', async (_name, keyOf) => {
        await expect(as(keyOf()).get('/api-keys/me')).resolves.toHaveProperty('status', 401)
      })

      it('should answer 403 for a key of a lower role', async () => {
        // Given:
        const viewer = await create(AuthRole.Viewer)

        // Then:
        await expect(as(viewer.key).get('/api-keys')).resolves.toHaveProperty('status', 403)
      })

    })

    describe('when a key manages a key of its own role or above', () => {

      it('should refuse an admin creating an admin', async () => {
        // Given:
        const admin = await create(AuthRole.Admin)

        // When:
        const response = await as(admin.key).post('/api-keys', {
          name: faker.lorem.word(),
          role: AuthRole.Admin,
        })

        // Then:
        expect(response.status).toBe(403)
      })

      it('should refuse an admin revoking an admin', async () => {
        // Given:
        const admin = await create(AuthRole.Admin)
        const other = await create(AuthRole.Admin)

        // When:
        const response = await as(admin.key).delete(`/api-keys/${ other.id }`)

        // Then:
        expect(response.status).toBe(403)
      })

    })

    describe('when the key to revoke is unknown', () => {

      it('should answer 404', async () => {
        await expect(as(owner.key).delete(`/api-keys/${ faker.string.uuid() }`)).resolves.toHaveProperty('status', 404)
      })

    })

    describe('when the id is no uuid', () => {

      it('should answer 400', async () => {
        await expect(as(owner.key).delete('/api-keys/not-an-id')).resolves.toHaveProperty('status', 400)
      })

    })

  })

})
