import { setTimeout as sleep } from 'node:timers/promises'

import { faker } from '@faker-js/faker'
import { AuthRole } from '@packages/auth'
import { API_KEY_HEADER, apiKeyHashOf } from '@packages/auth/api-key'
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

/**
 * The verifications a client IP gets a minute, as `ApiKeyStrategyProvider` sets them.
 */
const RATE_LIMIT = 60 as const

type StoredKey = {
  id: string
  key: string
}

type UpdateCount = {
  count: number
  id: string
}

describe('auth across processes', () => {

  let sut: AuthProcesses

  let database: Pool
  let owner: StoredKey
  let a: string
  let b: string

  const get = (url: string, key: string, ip = faker.internet.ipv4()): request.Test => request(url)
    .get('/api-keys/me')
    .set('x-forwarded-for', ip)
    .set(API_KEY_HEADER, key)

  /**
   * A key written straight into the table, as `issue` would write it.
   */
  const insertKey = async (role: AuthRole): Promise<StoredKey> => {
    const key = `ak_${ faker.string.alphanumeric(43) }`
    const { rows: [row] } = await database.query<{ id: string }>(
      'insert into api_keys (name, role, key_hash, key_prefix) values ($1, $2, $3, $4) returning id',
      [faker.lorem.word(), role, apiKeyHashOf(key), key.slice(0, 10)],
    )

    return {
      id: (row as { id: string }).id,
      key,
    }
  }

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
    owner = await insertKey(AuthRole.Owner)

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
      const viewer = await insertKey(AuthRole.Viewer)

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
      const viewer = await insertKey(AuthRole.Viewer)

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
      const keys = await Promise.all(Array.from({ length: 20 }, () => insertKey(AuthRole.Viewer)))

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
      const keys = await Promise.all(Array.from({ length: 5 }, () => insertKey(AuthRole.Viewer)))

      await Promise.all(keys.map(({ key }) => get(c, key)))

      // the use is noted without waiting for it, so give the push to the queue a moment
      await sleep(500)

      // When: it dies before its next batch, with no shutdown to send what it holds, and a key is used at a
      await sut.kill(c)
      await get(a, (await insertKey(AuthRole.Viewer)).key)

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
