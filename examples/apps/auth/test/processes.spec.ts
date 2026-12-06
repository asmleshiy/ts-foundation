import { setTimeout as sleep } from 'node:timers/promises'

import { faker } from '@faker-js/faker'
import { AuthRole } from '@packages/auth'
import { API_KEY_HEADER } from '@packages/auth/api-key'
import { SESSION_HEADER } from '@packages/auth/session'
import { Pool } from 'pg'
import request from 'supertest'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  AuthProcesses,
  buildAuth,
  createAuthDatabase,
} from './helpers/auth-processes'
import type { StoredKey, StoredUser } from './helpers/auth-rows'
import { insertKey, insertUser } from './helpers/auth-rows'

/**
 * The verifications a client IP gets a minute, as `ApiKeyStrategyProvider` sets them.
 */
const RATE_LIMIT = 60 as const

/**
 * The logins an email gets a minute, as `SessionsProvider` sets them.
 */
const LOGIN_LIMIT = 5 as const

type Tokens = {
  access_token: string
  refresh_token: string
}

type UpdateCount = {
  count: number
  id: string
}

describe('auth across processes', () => {

  let sut: AuthProcesses

  let database: Pool
  let ownerUser: StoredUser
  let owner: StoredKey
  let a: string
  let b: string

  const get = (url: string, key: string, ip = faker.internet.ipv4()): request.Test => request(url)
    .get('/api-keys/me')
    .set('x-forwarded-for', ip)
    .set(API_KEY_HEADER, key)

  const me = (url: string, token: string): request.Test => request(url)
    .get('/auth/me')
    .set('x-forwarded-for', faker.internet.ipv4())
    .set(SESSION_HEADER, `Bearer ${ token }`)

  const login = (url: string, { email, password }: StoredUser): request.Test => request(url)
    .post('/auth/login')
    .set('x-forwarded-for', faker.internet.ipv4())
    .send({ email, password })

  const loggedIn = async (url: string, user: StoredUser): Promise<Tokens> => {
    const { body } = await login(url, user)

    return body.data as Tokens
  }

  const refresh = (url: string, refresh_token: string): request.Test => request(url)
    .post('/auth/refresh')
    .set('x-forwarded-for', faker.internet.ipv4())
    .send({ refresh_token })

  const keyOf = (role: AuthRole, user_id = ownerUser.id): Promise<StoredKey> => insertKey(database, { role, user_id })

  const updatesOf = async (keys: StoredKey[]): Promise<UpdateCount[]> => {
    const { rows } = await database.query<UpdateCount>(
      'select id, count(*)::int as count from last_used_updates where id = any($1) group by id',
      [keys.map(({ id }) => id)],
    )

    return rows
  }

  beforeAll(async () => {
    const name = `auth_processes_${ faker.string.alphanumeric(8).toLowerCase() }`

    await buildAuth()

    const url = await createAuthDatabase(name)

    database = new Pool({ connectionString: url })
    await database.query(`
      create table last_used_updates (id uuid not null);
      create function note_last_used_update () returns trigger language plpgsql as $$
        begin
          insert into last_used_updates values (new.id);
          return new;
        end
      $$;
      create trigger last_used_updates after update of last_used_at on api_keys
        for each row execute function note_last_used_update();
    `)
    ownerUser = await insertUser(database, AuthRole.Owner)
    owner = await keyOf(AuthRole.Owner)

    sut = new AuthProcesses({
      database_url: url,
      project: `auth-${ faker.string.alphanumeric(8).toLowerCase() }`,
    })
    ;[a, b] = await sut.start(2) as [string, string]
  }, 60_000)

  afterAll(async () => {
    await sut.stop()
    await database.end()
  }, 30_000)

  describe('when one process cached a verification', () => {

    it('should let the other read it, though the key was revoked behind the cache', async () => {
      // Given: a verifies the key, then it is revoked in the table without dropping the cached verification
      const viewer = await keyOf(AuthRole.Viewer)

      await get(a, viewer.key)
      await database.query('update api_keys set revoked_at = now() where id = $1', [viewer.id])

      // When:
      const response = await get(b, viewer.key)

      // Then:
      expect(response.status).toBe(200)
    })

  })

  describe('when one process revokes a key', () => {

    it('should make the other refuse it at once', async () => {
      // Given: both processes verified the key
      const viewer = await keyOf(AuthRole.Viewer)

      await get(a, viewer.key)
      await get(b, viewer.key)

      // When:
      const revoked = await request(a)
        .delete(`/api-keys/${ viewer.id }`)
        .set('x-forwarded-for', faker.internet.ipv4())
        .set(API_KEY_HEADER, owner.key)

      // Then:
      expect(revoked.status).toBe(200)
      await expect(get(b, viewer.key)).resolves.toHaveProperty('status', 401)
    })

  })

  describe('when one process logs a session out', () => {

    it('should make the other refuse its access token at once', async () => {
      // Given: both processes verified the session
      const user = await insertUser(database, AuthRole.Viewer)
      const { access_token } = await loggedIn(a, user)

      await me(a, access_token)
      await me(b, access_token)

      // When:
      const loggedOut = await request(a)
        .post('/auth/logout')
        .set('x-forwarded-for', faker.internet.ipv4())
        .set(SESSION_HEADER, `Bearer ${ access_token }`)

      // Then:
      expect(loggedOut.status).toBe(204)
      await expect(me(b, access_token)).resolves.toHaveProperty('status', 401)
    })

  })

  describe('when one process disables a user', () => {

    it('should make the other refuse the user\'s session and key at once', async () => {
      // Given: b verified the user's session and key
      const user = await insertUser(database, AuthRole.Viewer)
      const key = await keyOf(AuthRole.Viewer, user.id)
      const { access_token } = await loggedIn(b, user)

      await me(b, access_token)
      await get(b, key.key)

      // When:
      const disabled = await request(a)
        .patch(`/users/${ user.id }/disable`)
        .set('x-forwarded-for', faker.internet.ipv4())
        .set(API_KEY_HEADER, owner.key)

      // Then:
      expect(disabled.status).toBe(200)
      await expect(me(b, access_token)).resolves.toHaveProperty('status', 401)
      await expect(get(b, key.key)).resolves.toHaveProperty('status', 401)
    })

  })

  describe('when a refresh token is sent to both processes within the grace window', () => {

    it('should answer the same new pair at both', async () => {
      // Given: a rotated the token
      const user = await insertUser(database, AuthRole.Viewer)
      const { refresh_token } = await loggedIn(a, user)
      const first = await refresh(a, refresh_token)

      // When:
      const second = await refresh(b, refresh_token)

      // Then:
      expect([first.status, second.status]).toEqual([201, 201])
      expect(second.body.data).toEqual(first.body.data)
    })

  })

  describe('when one email logs in at both processes', () => {

    it('should spend one limit across them', async () => {
      // Given: the email spends its logins, at one process or the other
      const user = await insertUser(database, AuthRole.Viewer)
      const spent = await Promise.all(Array.from(
        { length: LOGIN_LIMIT },
        (_, index) => login(index % 2 ? a : b, user),
      ))

      // When:
      const response = await login(a, user)

      // Then:
      expect(spent.map(({ status }) => status)).toEqual(Array.from({ length: LOGIN_LIMIT }, () => 201))
      expect(response.status).toBe(429)
    })

  })

  describe('when one client IP verifies at both processes', () => {

    it('should spend one limit across them', async () => {
      // Given: the IP spends half its verifications at each process
      const ip = faker.internet.ipv4()
      const spent = await Promise.all(Array.from(
        { length: RATE_LIMIT },
        (_, index) => get(index % 2 ? a : b, owner.key, ip),
      ))

      // When:
      const [atA, atB] = await Promise.all([get(a, owner.key, ip), get(b, owner.key, ip)])

      // Then:
      expect(spent.map(({ status }) => status)).toEqual(Array.from({ length: RATE_LIMIT }, () => 200))
      expect([atA.status, atB.status]).toEqual([429, 429])
    })

  })

  describe('when both processes note the uses of keys', () => {

    it('should write each use once', async () => {
      // Given: each key used once, at one process or the other
      const keys = await Promise.all(Array.from({ length: 20 }, () => keyOf(AuthRole.Viewer)))

      // When:
      await Promise.all(keys.map(({ key }, index) => get(index % 2 ? a : b, key)))

      // Then: every key's last_used_at is written, and a batch sent twice would update a key again
      await vi.waitFor(async () => expect(await updatesOf(keys)).toHaveLength(keys.length), {
        interval: 500,
        timeout: 15_000,
      })

      // a duplicate would come with a later batch, so wait one more Bulk period (5 s) before counting
      await sleep(6_000)
      expect((await updatesOf(keys)).map(({ count }) => count)).toEqual(keys.map(() => 1))
    }, 30_000)

    it('should write the uses a killed process left behind', async () => {
      // Given: a third process notes the uses of keys
      const [c] = await sut.start(1) as [string]
      const keys = await Promise.all(Array.from({ length: 5 }, () => keyOf(AuthRole.Viewer)))

      await Promise.all(keys.map(({ key }) => get(c, key)))

      // the use is noted without waiting for it, so give the push to the queue a moment
      await sleep(500)

      // When: it dies before its next batch, with no shutdown to send what it holds, and a key is used at a
      await sut.kill(c)
      await get(a, (await keyOf(AuthRole.Viewer)).key)

      /**
       * Then: a process sends only after a push of its own, so a's batch claims c's leftovers with its own use; 40 s
       * covers the rare batch c claimed before dying, held for its 30 s claim
       */
      await vi.waitFor(async () => expect(await updatesOf(keys)).toHaveLength(keys.length), {
        interval: 500,
        timeout: 40_000,
      })
    }, 60_000)

  })

})
