import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { MemoryLockStore, StoreKey } from '..'

const TTL_MS = 1_000

describe(MemoryLockStore.name, () => {

  let sut: MemoryLockStore

  let key: StoreKey

  const acquire = (): Promise<string | undefined> => sut.acquire({
    key,
    ttl_ms: TTL_MS,
  })

  beforeEach(() => {
    vi.useFakeTimers()
    sut = new MemoryLockStore()
    key = { name: faker.string.alpha(10) }
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('acquire', () => {

    it('should return a token for a free key', async () => {
      await expect(acquire()).resolves.toEqual(expect.any(String))
    })

    it('should return undefined while the lock is held', async () => {
      // Given:
      await acquire()

      // When:
      vi.advanceTimersByTime(TTL_MS - 1)

      // Then:
      await expect(acquire()).resolves.toBeUndefined()
    })

    it('should return a new token once the lock expired', async () => {
      // Given:
      const first = await acquire()

      // When:
      vi.advanceTimersByTime(TTL_MS)

      const second = await acquire()

      // Then:
      expect(second).toEqual(expect.any(String))
      expect(second).not.toBe(first)
    })

    it('should give one token to parallel calls', async () => {
      // When:
      const tokens = await Promise.all([acquire(), acquire(), acquire()])

      // Then:
      expect(tokens.filter(Boolean)).toHaveLength(1)
    })

  })

  describe('extend', () => {

    it('should keep the lock ttl_ms from now for its holder', async () => {
      // Given: a lock about to expire
      const token = await acquire() ?? ''

      vi.advanceTimersByTime(TTL_MS - 1)

      // When:
      const extended = await sut.extend({
        key,
        token,
        ttl_ms: TTL_MS,
      })

      vi.advanceTimersByTime(TTL_MS - 1)

      // Then:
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

      vi.advanceTimersByTime(TTL_MS)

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

      vi.advanceTimersByTime(TTL_MS)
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

})
