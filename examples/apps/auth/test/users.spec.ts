import { Project } from '@examples/project'
import { faker } from '@faker-js/faker'
import { INestApplication, Logger } from '@nestjs/common'
import { AuthRole } from '@packages/auth'
import { API_KEY_HEADER } from '@packages/auth/api-key'
import { SESSION_HEADER } from '@packages/auth/session'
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

type Created = {
  email: string
  id: string
  password: string
  role: AuthRole
}

const authDatabaseUrl = (): string => {
  const url = new URL((JSON.parse(process.env.DATABASE_CONFIG_JSON ?? '{}') as { url: string }).url)

  url.pathname = '/auth'

  return url.toString()
}

describe('the users of auth', () => {

  let sut: INestApplication

  let url: string
  let owner: ApiKeyIssued
  let ownerUser: UserIssued

  /**
   * Each call comes from an IP of its own, so the verifications of one spec never spend another's limit.
   */
  const as = (key: string) => {
    const of = (call: request.Test): request.Test => call
      .set('x-forwarded-for', faker.internet.ipv4())
      .set(API_KEY_HEADER, key)

    return {
      get: (path: string) => of(request(url).get(path)),
      patch: (path: string) => of(request(url).patch(path)),
      post: (path: string, body: object) => of(request(url)
        .post(path)
        .send(body)),
    }
  }

  const bodyOf = (role: AuthRole) => ({
    email: faker.internet.email(),
    name: faker.person.fullName(),
    password: faker.internet.password({ length: 16 }),
    role,
  })

  const create = async (role: AuthRole, by: string = owner.key): Promise<Created> => {
    const body = bodyOf(role)
    const { body: { data } } = await as(by).post('/users', body)

    return {
      ...body,
      email: data.email,
      id: data.id,
    }
  }

  /**
   * A key of `role` owned by `user_id`, issued as the script does.
   */
  const keyOf = (role: AuthRole, user_id: string): Promise<ApiKeyIssued> => sut
    .get<ApiKeysService>(API_KEYS_SERVICE)
    .issue({
      name: faker.lorem.word(),
      role,
      user_id,
    })

  const login = ({ email, password }: Pick<Created, 'email' | 'password'>): request.Test => request(url)
    .post('/auth/login')
    .set('x-forwarded-for', faker.internet.ipv4())
    .send({ email, password })

  beforeAll(async () => {
    Logger.overrideLogger(false)
    vi.stubEnv('PROJECT_NAME', `auth-${ faker.string.alphanumeric(8).toLowerCase() }`)
    vi.stubEnv('PROJECT_ENV', 'dev')
    vi.stubEnv('PROJECT_PORT', '0')
    vi.stubEnv('DATABASE_CONFIG_JSON', JSON.stringify({ url: authDatabaseUrl() }))

    sut = await Project.bootstrap({ module: AppModule })
    url = await sut.getUrl()
    ownerUser = await sut
      .get<UsersService>(USERS_SERVICE)
      .issue({
        email: faker.internet.email(),
        name: faker.person.fullName(),
        password: faker.internet.password({ length: 16 }),
        role: AuthRole.Owner,
      })
    owner = await keyOf(AuthRole.Owner, ownerUser.id)
  })

  afterAll(async () => {
    await sut.close()
    vi.unstubAllEnvs()
  })

  describe('happy path', () => {

    describe('when an owner creates a user', () => {

      it('should answer 201 with the user, its email kept lowercased and trimmed, and no password', async () => {
        // Given:
        const body = bodyOf(AuthRole.Editor)

        // When:
        const response = await as(owner.key).post('/users', {
          ...body,
          email: `  ${ body.email.toUpperCase() } `,
        })

        // Then:
        expect(response.status).toBe(201)
        expect(response.body.data).toEqual({
          created_at: expect.any(String),
          created_by: ownerUser.id,
          email: body.email.toLowerCase(),
          id: expect.any(String),
          name: body.name,
          role: AuthRole.Editor,
        })
      })

      it('should let the new user log in', async () => {
        // Given:
        const created = await create(AuthRole.Viewer)

        // When:
        const response = await login(created)

        // Then:
        expect(response.status).toBe(201)
      })

      it('should write an audit line naming its creator', async () => {
        // When:
        const created = await create(AuthRole.Viewer)

        // Then:
        await vi.waitFor(() => expect(pinoInfo).toHaveBeenCalledWith(expect.objectContaining({
          args: {
            created_by: ownerUser.id,
            role: AuthRole.Viewer,
            user_id: created.id,
          },
        })))
      })

    })

    describe('when an admin lists the users', () => {

      it('should answer every user, newest first, without a password hash', async () => {
        // Given:
        const first = await create(AuthRole.Viewer)
        const second = await create(AuthRole.Viewer)

        // When:
        const response = await as(owner.key).get('/users')

        // Then:
        const ids: string[] = response.body.data.map(({ id }: { id: string }) => id)

        expect(response.status).toBe(200)
        expect(ids.indexOf(second.id)).toBeLessThan(ids.indexOf(first.id))
        expect(response.body.data[0]).not.toHaveProperty('password_hash')
      })

    })

    describe('when an owner disables a user', () => {

      it('should answer the user with disabled_at', async () => {
        // Given:
        const created = await create(AuthRole.Editor)

        // When:
        const response = await as(owner.key).patch(`/users/${ created.id }/disable`)

        // Then:
        expect(response.status).toBe(200)
        expect(response.body.data.disabled_at).toEqual(expect.any(String))
      })

      it('should refuse the user\'s session and key at once, though their verifications were cached', async () => {
        // Given: the user's session and key were verified, so their verifications are cached
        const created = await create(AuthRole.Editor)
        const key = await keyOf(AuthRole.Viewer, created.id)
        const { body: { data: { access_token } } } = await login(created)
        const me = (): request.Test => request(url)
          .get('/auth/me')
          .set('x-forwarded-for', faker.internet.ipv4())
          .set(SESSION_HEADER, `Bearer ${ access_token }`)

        await me()
        await as(key.key).get('/auth/me')

        // When:
        await as(owner.key).patch(`/users/${ created.id }/disable`)

        // Then:
        await expect(me()).resolves.toHaveProperty('status', 401)
        await expect(as(key.key).get('/auth/me')).resolves.toHaveProperty('status', 401)
      })

      it('should refuse the user\'s login', async () => {
        // Given:
        const created = await create(AuthRole.Editor)

        // When:
        await as(owner.key).patch(`/users/${ created.id }/disable`)

        // Then:
        await expect(login(created)).resolves.toHaveProperty('status', 401)
      })

      it('should keep the first disabled_at when disabled twice', async () => {
        // Given:
        const created = await create(AuthRole.Editor)
        const first = await as(owner.key).patch(`/users/${ created.id }/disable`)

        // When:
        const second = await as(owner.key).patch(`/users/${ created.id }/disable`)

        // Then:
        expect(second.body.data.disabled_at).toBe(first.body.data.disabled_at)
      })

    })

  })

  describe('when the docs are read', () => {

    it('should describe each DTO under its own name, its picked fields included', async () => {
      // When:
      const response = await request(url).get('/docs/openapi.json')

      // Then:
      const { schemas } = response.body.components

      expect(Object.keys(schemas)).toEqual(expect.arrayContaining(['CreateUserBodyDto', 'UserResponseDto']))
      expect(Object.keys(schemas.CreateUserBodyDto.properties)).toEqual(['email', 'name', 'password', 'role'])
      expect(schemas.UserResponseDto.properties).not.toHaveProperty('password')
    })

  })

  describe('error paths', () => {

    describe('when the email is taken', () => {

      it('should answer 409, whatever its case', async () => {
        // Given:
        const created = await create(AuthRole.Viewer)

        // When:
        const response = await as(owner.key).post('/users', {
          ...bodyOf(AuthRole.Viewer),
          email: created.email.toUpperCase(),
        })

        // Then:
        expect(response.status).toBe(409)
      })

    })

    describe('when the body breaks a field\'s rule', () => {

      it.each<[string, object]>([
        ['a password under 12 characters', { password: faker.string.alphanumeric(11) }],
        ['an email of another form', { email: faker.lorem.word() }],
        ['a blank name', { name: '   ' }],
        ['a role of none', { role: faker.lorem.word() }],
      ])('should answer 400 for %s', async (_name, broken) => {
        await expect(as(owner.key).post('/users', {
          ...bodyOf(AuthRole.Viewer),
          ...broken,
        })).resolves.toHaveProperty('status', 400)
      })

    })

    describe('when a caller manages a user of its own role or above', () => {

      it('should refuse an admin creating an admin', async () => {
        // Given:
        const admin = await keyOf(AuthRole.Admin, ownerUser.id)

        // When:
        const response = await as(admin.key).post('/users', bodyOf(AuthRole.Admin))

        // Then:
        expect(response.status).toBe(403)
      })

      it('should refuse an admin disabling an admin', async () => {
        // Given:
        const admin = await keyOf(AuthRole.Admin, ownerUser.id)
        const other = await create(AuthRole.Admin)

        // When:
        const response = await as(admin.key).patch(`/users/${ other.id }/disable`)

        // Then:
        expect(response.status).toBe(403)
      })

    })

    describe('when the caller is no admin', () => {

      it('should answer 403', async () => {
        // Given:
        const editor = await keyOf(AuthRole.Editor, ownerUser.id)

        // Then:
        await expect(as(editor.key).get('/users')).resolves.toHaveProperty('status', 403)
      })

    })

    describe('when the user to disable is unknown', () => {

      it('should answer 404', async () => {
        await expect(as(owner.key).patch(`/users/${ faker.string.uuid() }/disable`))
          .resolves
          .toHaveProperty('status', 404)
      })

    })

  })

})
