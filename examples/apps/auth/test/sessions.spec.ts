import { Project } from '@examples/project'
import { faker } from '@faker-js/faker'
import { INestApplication, Logger } from '@nestjs/common'
import { AuthCallerKind, AuthRole, tokenHashOf } from '@packages/auth'
import { API_KEY_HEADER } from '@packages/auth/api-key'
import {
  SESSION_ACCESS_PREFIX,
  SESSION_HEADER,
  SESSION_REFRESH_PREFIX,
} from '@packages/auth/session'
import { Method } from '@ts-foundation/core/decorators'
import type { Combine } from '@ts-foundation/core/types'
import { Client } from 'pg'
import request from 'supertest'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import type { ApiKeysService } from '../src/api-keys'
import { API_KEYS_SERVICE } from '../src/api-keys'
import { AppModule } from '../src/app/app.module'
import { SESSIONS_REFRESHED_SHARED } from '../src/sessions'
import type { UserIssued, UsersService } from '../src/users'
import { USERS_SERVICE } from '../src/users'

const pinoInfo = vi.hoisted(() => vi.fn())

vi.mock('pino', async original => ({
  ...await original<typeof import('pino')>(),
  pino: () => ({
    debug: vi.fn(),
    error: vi.fn(),
    flush: vi.fn(),
    info: pinoInfo,
    warn: vi.fn(),
  }),
}))

/**
 * The logins an email gets a minute, as `SessionsProvider` sets them.
 */
const LOGIN_LIMIT = 5 as const

const ACCESS_TTL_MS = 900_000 as const

type Tokens = {
  access_expires_at: string
  access_token: string
  expires_at: string
  refresh_token: string
}

type User = Combine<
  & UserIssued
  & { password: string }
>

const authDatabaseUrl = (): string => {
  const url = new URL((JSON.parse(process.env.DATABASE_CONFIG_JSON ?? '{}') as { url: string }).url)

  url.pathname = '/auth'

  return url.toString()
}

describe('the sessions of auth', () => {

  let sut: INestApplication

  let database: Client
  let url: string

  /**
   * A user of its own for each spec, so the logins of one never spend another's limit.
   */
  const newUser = async (role: AuthRole = AuthRole.Viewer): Promise<User> => {
    const password = faker.internet.password({ length: 16 })
    const issued = await sut
      .get<UsersService>(USERS_SERVICE)
      .issue({
        email: faker.internet.email(),
        name: faker.person.fullName(),
        password,
        role,
      })

    return {
      ...issued,
      password,
    }
  }

  const login = ({ email, password }: Pick<User, 'email' | 'password'>): request.Test => request(url)
    .post('/auth/login')
    .set('x-forwarded-for', faker.internet.ipv4())
    .send({ email, password })

  const loggedIn = async (user: User): Promise<Tokens> => {
    const { body } = await login(user)

    return body.data as Tokens
  }

  const refresh = (refresh_token: string): request.Test => request(url)
    .post('/auth/refresh')
    .set('x-forwarded-for', faker.internet.ipv4())
    .send({ refresh_token })

  const asBearer = (token: string) => {
    const of = (call: request.Test): request.Test => call
      .set('x-forwarded-for', faker.internet.ipv4())
      .set(SESSION_HEADER, `Bearer ${ token }`)

    return {
      get: (path: string) => of(request(url).get(path)),
      post: (path: string) => of(request(url).post(path)),
    }
  }

  /**
   * Moves a rotation `ms` into the past and drops the pair the grace window holds for its old token, as if `ms` had
   * passed.
   */
  const rotatedAgo = async (refresh_token: string, ms: number): Promise<void> => {
    const refresh_hash = tokenHashOf(refresh_token)

    await database.query(
      'update sessions set rotated_at = now() - make_interval(secs => $2) where previous_hash = $1',
      [refresh_hash, ms / 1_000],
    )
    await Method.forget({
      id: refresh_hash,
      shared: SESSIONS_REFRESHED_SHARED,
    })
  }

  beforeAll(async () => {
    Logger.overrideLogger(false)
    vi.stubEnv('PROJECT_NAME', `auth-${ faker.string.alphanumeric(8).toLowerCase() }`)
    vi.stubEnv('PROJECT_ENV', 'dev')
    vi.stubEnv('PROJECT_PORT', '0')
    vi.stubEnv('DATABASE_CONFIG_JSON', JSON.stringify({ url: authDatabaseUrl() }))

    database = new Client({ connectionString: authDatabaseUrl() })
    await database.connect()
    sut = await Project.bootstrap({ module: AppModule })
    url = await sut.getUrl()
  })

  afterAll(async () => {
    await sut.close()
    await database.end()
    vi.unstubAllEnvs()
  })

  describe('happy path', () => {

    describe('when a user logs in', () => {

      it('should answer 201 with an access token for 15 minutes and a refresh token', async () => {
        // Given:
        const user = await newUser()
        const before = Date.now()

        // When:
        const response = await login(user)

        // Then:
        const { access_expires_at, access_token, refresh_token } = response.body.data as Tokens

        expect(response.status).toBe(201)
        expect([access_token.slice(0, 3), refresh_token.slice(0, 3)]).toEqual([
          SESSION_ACCESS_PREFIX,
          SESSION_REFRESH_PREFIX,
        ])
        expect(Date.parse(access_expires_at)).toBeGreaterThanOrEqual(before + ACCESS_TTL_MS)
      })

      it('should let the access token call a route as the user\'s session', async () => {
        // Given:
        const user = await newUser(AuthRole.Editor)
        const { access_token } = await loggedIn(user)

        // When:
        const response = await asBearer(access_token).get('/auth/me')

        // Then:
        expect(response.status).toBe(200)
        expect(response.body.data).toEqual({
          id: user.id,
          kind: AuthCallerKind.Session,
          name: user.name,
          role: AuthRole.Editor,
        })
      })

      it('should write an audit line of the login', async () => {
        // Given:
        const user = await newUser()

        // When:
        await login(user)

        // Then:
        await vi.waitFor(() => expect(pinoInfo).toHaveBeenCalledWith(expect.objectContaining({
          args: expect.objectContaining({
            session_id: expect.any(String),
            user_id: user.id,
          }),
        })))
      })

    })

    describe('when a key asks who it is', () => {

      it('should answer the key as an API key caller', async () => {
        // Given:
        const user = await newUser(AuthRole.Admin)
        const key = await sut
          .get<ApiKeysService>(API_KEYS_SERVICE)
          .issue({
            name: faker.lorem.word(),
            role: AuthRole.Viewer,
            user_id: user.id,
          })

        // When:
        const response = await request(url)
          .get('/auth/me')
          .set('x-forwarded-for', faker.internet.ipv4())
          .set(API_KEY_HEADER, key.key)

        // Then:
        expect(response.body.data).toEqual({
          id: key.id,
          kind: AuthCallerKind.ApiKey,
          name: key.name,
          role: AuthRole.Viewer,
        })
      })

    })

    describe('when a session is refreshed', () => {

      it('should answer a new pair that calls a route', async () => {
        // Given:
        const { refresh_token } = await loggedIn(await newUser())

        // When:
        const response = await refresh(refresh_token)

        // Then:
        const next = response.body.data as Tokens

        expect(response.status).toBe(201)
        expect(next.refresh_token).not.toBe(refresh_token)
        await expect(asBearer(next.access_token).get('/auth/me')).resolves.toHaveProperty('status', 200)
      })

      it('should refuse the old access token at once, though its verification was cached', async () => {
        // Given: the access token was verified, so its verification is cached
        const { access_token, refresh_token } = await loggedIn(await newUser())

        await asBearer(access_token).get('/auth/me')

        // When:
        await refresh(refresh_token)

        // Then:
        await expect(asBearer(access_token).get('/auth/me')).resolves.toHaveProperty('status', 401)
      })

    })

    describe('when a session logs out', () => {

      it('should answer 204 and refuse its access token at once', async () => {
        // Given: the access token was verified, so its verification is cached
        const { access_token } = await loggedIn(await newUser())

        await asBearer(access_token).get('/auth/me')

        // When:
        const response = await asBearer(access_token).post('/auth/logout')

        // Then:
        expect(response.status).toBe(204)
        await expect(asBearer(access_token).get('/auth/me')).resolves.toHaveProperty('status', 401)
      })

      it('should refuse its refresh token', async () => {
        // Given:
        const { access_token, refresh_token } = await loggedIn(await newUser())

        // When:
        await asBearer(access_token).post('/auth/logout')

        // Then:
        await expect(refresh(refresh_token)).resolves.toHaveProperty('status', 401)
      })

    })

  })

  describe('edge cases', () => {

    describe('when the email is sent in another case, with spaces', () => {

      it('should log the user in', async () => {
        // Given:
        const user = await newUser()

        // When:
        const response = await login({
          email: ` ${ user.email.toUpperCase() } `,
          password: user.password,
        })

        // Then:
        expect(response.status).toBe(201)
      })

    })

    describe('when a session is used', () => {

      it('should write last_used_at in a batch, a few seconds later', async () => {
        // Given:
        const { access_token } = await loggedIn(await newUser())

        // When:
        await asBearer(access_token).get('/auth/me')

        // Then:
        await vi.waitFor(async () => {
          const { rows: [row] } = await database.query(
            'select last_used_at from sessions where access_hash = $1',
            [tokenHashOf(access_token)],
          )

          expect(row.last_used_at).toEqual(expect.any(Date))
        }, {
          interval: 500,
          timeout: 12_000,
        })
      }, 15_000)

    })

    describe('when a refresh token is sent again within the grace window', () => {

      it('should answer the same pair', async () => {
        // Given:
        const { refresh_token } = await loggedIn(await newUser())
        const first = await refresh(refresh_token)

        // When:
        const second = await refresh(refresh_token)

        // Then:
        expect(second.status).toBe(201)
        expect(second.body.data).toEqual(first.body.data)
      })

      it('should answer 409 when the pair it was rotated to is no longer held', async () => {
        // Given: the pair the grace window held is gone, the rotation 1 second old
        const { refresh_token } = await loggedIn(await newUser())

        await refresh(refresh_token)
        await rotatedAgo(refresh_token, 1_000)

        // When:
        const response = await refresh(refresh_token)

        // Then:
        expect(response.status).toBe(409)
      })

    })

    describe('when one email logs in more often than the limit', () => {

      it('should answer 429 over it and keep other emails apart', async () => {
        // Given: the email spends its logins on wrong passwords
        const user = await newUser()
        const other = await newUser()

        await Promise.all(Array.from({ length: LOGIN_LIMIT }, () => login({
          email: user.email,
          password: faker.internet.password({ length: 16 }),
        })))

        // When:
        const response = await login(user)

        // Then:
        expect(response.status).toBe(429)
        await expect(login(other)).resolves.toHaveProperty('status', 201)
      })

    })

  })

  describe('error paths', () => {

    describe('when a login does not match an enabled user', () => {

      it.each<[string, (user: User) => Promise<Pick<User, 'email' | 'password'>>]>([
        ['a wrong password', async ({ email }) => ({
          email,
          password: faker.internet.password({ length: 16 }),
        })],
        ['an unknown email', async ({ password }) => ({
          email: faker.internet.email(),
          password,
        })],
        ['a disabled user', async ({ email, id, password }) => {
          await database.query('update users set disabled_at = now() where id = $1', [id])

          return { email, password }
        }],
      ])('should answer 401 for %s, the same answer as for the others', async (_name, credentialsOf) => {
        // Given:
        const credentials = await credentialsOf(await newUser())

        // When:
        const response = await login(credentials)

        // Then:
        expect(response.status).toBe(401)
        expect(response.body.error.message).toBe('The email or the password is wrong')
      })

    })

    describe('when the login body breaks a field\'s rule', () => {

      it.each<[string, object]>([
        ['no password', { email: faker.internet.email() }],
        ['an email of another form', {
          email: faker.lorem.word(),
          password: faker.internet.password(),
        }],
      ])('should answer 400 for %s', async (_name, body) => {
        await expect(request(url)
          .post('/auth/login')
          .set('x-forwarded-for', faker.internet.ipv4())
          .send(body)).resolves.toHaveProperty('status', 400)
      })

    })

    describe('when a refresh token was used before, after the grace window', () => {

      it('should answer 401 and revoke the session', async () => {
        // Given: the token was rotated a minute ago, its new access token still valid
        const { refresh_token } = await loggedIn(await newUser())
        const { body: { data: next } } = await refresh(refresh_token)

        await rotatedAgo(refresh_token, 60_000)

        // When:
        const response = await refresh(refresh_token)

        // Then:
        expect(response.status).toBe(401)
        await expect(asBearer((next as Tokens).access_token).get('/auth/me')).resolves.toHaveProperty('status', 401)
      })

    })

    describe('when the token sent to refresh is no refresh token of a session', () => {

      it.each<[string, () => Promise<string>]>([
        ['an access token', async () => (await loggedIn(await newUser())).access_token],
        ['an unknown refresh token', async () => `${ SESSION_REFRESH_PREFIX }${ faker.string.alphanumeric(43) }`],
      ])('should answer 401 for %s', async (_name, tokenOf) => {
        await expect(refresh(await tokenOf())).resolves.toHaveProperty('status', 401)
      })

    })

    describe('when an API key logs out', () => {

      it('should answer 403', async () => {
        // Given:
        const user = await newUser(AuthRole.Admin)
        const key = await sut
          .get<ApiKeysService>(API_KEYS_SERVICE)
          .issue({
            name: faker.lorem.word(),
            role: AuthRole.Viewer,
            user_id: user.id,
          })

        // When:
        const response = await request(url)
          .post('/auth/logout')
          .set('x-forwarded-for', faker.internet.ipv4())
          .set(API_KEY_HEADER, key.key)

        // Then:
        expect(response.status).toBe(403)
      })

    })

  })

})
