import { faker } from '@faker-js/faker'
import { LockStore, StoreKey } from '@ts-foundation/core/stores'
import { sleep } from '@ts-foundation/core/utils'
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import { freshKey, StoreFactory } from './key'

const TTL_MS = 200

/**
 * @description The `LockStore` contract: run it from a spec with a factory for the store under test.
 */
export const describeLockStoreContract = (name: string, factory: StoreFactory<LockStore>): void => {
  describe(`${ name } (LockStore contract)`, () => {

    let sut: LockStore

    let key: StoreKey

    const acquire = (): Promise<string | undefined> => sut.acquire({
      key,
      ttl_ms: TTL_MS,
    })

    beforeEach(async () => {
      sut = await factory()
      key = freshKey()
    })

    describe('acquire', () => {

      it('should return a token for a free key', async () => {
        await expect(acquire()).resolves.toEqual(expect.any(String))
      })

      it('should return undefined while the lock is held', async () => {
        // Given:
        await acquire()

        // Then:
        await expect(acquire()).resolves.toBeUndefined()
      })

      it('should return a new token once the lock expired', async () => {
        // Given:
        const first = await acquire()

        // When:
        await sleep(TTL_MS * 1.5)

        const second = await acquire()

        // Then:
        expect(second).toEqual(expect.any(String))
        expect(second).not.toBe(first)
      })

      it('should give one token to parallel calls', async () => {
        // When:
        const tokens = await Promise.all([acquire(), acquire(), acquire(), acquire(), acquire()])

        // Then:
        expect(tokens.filter(Boolean)).toHaveLength(1)
      })

    })

    describe('extend', () => {

      it('should keep the lock ttl_ms from now for its holder', async () => {
        // Given: a lock past half its ttl
        const token = await acquire() ?? ''

        await sleep(TTL_MS / 2)

        // When:
        const extended = await sut.extend({
          key,
          token,
          ttl_ms: TTL_MS,
        })

        await sleep(TTL_MS * 0.75)

        // Then: held past the first expiry
        expect(extended).toBe(true)
        await expect(acquire()).resolves.toBeUndefined()
      })

      it('should return false for another token', async () => {
        // Given:
        await acquire()

        // Then:
        await expect(sut.extend({
          key,
          token: faker.string.uuid(),
          ttl_ms: TTL_MS,
        })).resolves.toBe(false)
      })

      it('should return false once the lock expired', async () => {
        // Given:
        const token = await acquire() ?? ''

        await sleep(TTL_MS * 1.5)

        // Then:
        await expect(sut.extend({
          key,
          token,
          ttl_ms: TTL_MS,
        })).resolves.toBe(false)
      })

    })

    describe('release', () => {

      it('should free the key for its holder', async () => {
        // Given:
        const token = await acquire() ?? ''

        // When:
        await sut.release({
          key,
          token,
        })

        // Then:
        await expect(acquire()).resolves.toEqual(expect.any(String))
      })

      it('should NOT free the key for another token', async () => {
        // Given:
        await acquire()

        // When:
        await sut.release({
          key,
          token: faker.string.uuid(),
        })

        // Then:
        await expect(acquire()).resolves.toBeUndefined()
      })

      it('should NOT let an expired holder free a newer lock', async () => {
        // Given: the first lock expired and a second holder took the key
        const stale = await acquire() ?? ''

        await sleep(TTL_MS * 1.5)
        await acquire()

        // When:
        await sut.release({
          key,
          token: stale,
        })

        // Then:
        await expect(acquire()).resolves.toBeUndefined()
      })

    })

    describe('delete (optional)', () => {

      /**
       * A store without `delete` has nothing to check here.
       */
      const remove = async (): Promise<boolean> => {
        if (!sut.delete) return false

        await sut.delete({ key })

        return true
      }

      it('should free the key whoever holds it', async () => {
        // Given:
        const token = await acquire() ?? ''

        // When:
        if (!await remove()) return

        // Then:
        await expect(sut.extend({
          key,
          token,
          ttl_ms: TTL_MS,
        })).resolves.toBe(false)
        await expect(acquire()).resolves.toEqual(expect.any(String))
      })

      it('should NOT let the old holder free the new lock', async () => {
        // Given:
        const stale = await acquire() ?? ''

        if (!await remove()) return

        await acquire()

        // When:
        await sut.release({
          key,
          token: stale,
        })

        // Then:
        await expect(acquire()).resolves.toBeUndefined()
      })

      it('should resolve for a missing key', async () => {
        await expect(remove()).resolves.toBeDefined()
      })

    })

  })
}
