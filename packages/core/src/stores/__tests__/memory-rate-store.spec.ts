import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { MemoryRateStore, RateTakeResult, StoreKey } from '..'

const LIMIT = 2
const PER_MS = 1_000

describe(MemoryRateStore.name, () => {

  let sut: MemoryRateStore

  let key: StoreKey

  const take = (limit: number = LIMIT): Promise<RateTakeResult> => sut.take({
    key,
    limit,
    per_ms: PER_MS,
  })

  beforeEach(() => {
    vi.useFakeTimers()
    sut = new MemoryRateStore()
    key = { name: faker.string.alpha(10) }
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('when fewer than limit starts fall in the window', () => {

    it('should allow the start', async () => {
      // Given:
      await take()

      // Then:
      await expect(take()).resolves.toEqual({
        allowed: true,
        retry_in_ms: 0,
      })
    })

  })

  describe('when the window is full', () => {

    it('should deny the start with the time until the oldest start leaves', async () => {
      // Given: starts at 0 and 300 ms
      await take()
      vi.advanceTimersByTime(300)
      await take()

      // When:
      vi.advanceTimersByTime(200)

      // Then:
      await expect(take()).resolves.toEqual({
        allowed: false,
        retry_in_ms: PER_MS - 500,
      })
    })

    it('should allow a start once the oldest start left the window', async () => {
      // Given:
      await take()
      await take()

      // When:
      vi.advanceTimersByTime(PER_MS)

      // Then:
      await expect(take()).resolves.toEqual({
        allowed: true,
        retry_in_ms: 0,
      })
    })

    it('should NOT record a denied start', async () => {
      // Given: a full window and a denied start at 500 ms
      await take()
      await take()
      vi.advanceTimersByTime(PER_MS / 2)
      await take()

      // When: the first two starts leave the window
      vi.advanceTimersByTime(PER_MS / 2)

      // Then: two starts fit again
      await expect(take()).resolves.toEqual(expect.objectContaining({ allowed: true }))
      await expect(take()).resolves.toEqual(expect.objectContaining({ allowed: true }))
    })

  })

  describe('when another key is used', () => {

    it('should count it on its own', async () => {
      // Given:
      await take()
      await take()

      // When:
      const result = await sut.take({
        key: { name: faker.string.alpha(12) },
        limit: LIMIT,
        per_ms: PER_MS,
      })

      // Then:
      expect(result.allowed).toBe(true)
    })

  })

  describe('when limit is 0', () => {

    it('should deny every start', async () => {
      await expect(take(0)).resolves.toEqual({
        allowed: false,
        retry_in_ms: PER_MS,
      })
    })

  })

})
