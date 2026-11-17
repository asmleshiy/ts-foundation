import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { MemoryQueueStore, QueueEntry, StoreKey } from '..'

const TTL_MS = 1_000
const LIMIT = 10

describe(MemoryQueueStore.name, () => {

  let sut: MemoryQueueStore

  let key: StoreKey
  let value: string

  const claim = (): Promise<QueueEntry[]> => sut.claim({
    key,
    limit: LIMIT,
    ttl_ms: TTL_MS,
  })

  const push = (pushed: string = value): Promise<void> => sut.push({
    key,
    values: [pushed],
  })

  beforeEach(() => {
    vi.useFakeTimers()
    sut = new MemoryQueueStore()
    key = { name: faker.string.alpha(10) }
    value = faker.string.alpha(10)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('claim', () => {

    it('should keep the entries claimed until ttl_ms has passed', async () => {
      // Given:
      await push()
      await claim()

      // When:
      vi.advanceTimersByTime(TTL_MS - 1)

      // Then:
      await expect(claim()).resolves.toEqual([])
    })

    it('should return the entries again once ttl_ms has passed', async () => {
      // Given:
      await push()
      await claim()

      // When:
      vi.advanceTimersByTime(TTL_MS)

      // Then:
      await expect(claim()).resolves.toEqual([expect.objectContaining({ value })])
    })

  })

  describe('extend', () => {

    it('should keep the entries claimed ttl_ms from the extension', async () => {
      // Given: a claim about to expire
      await push()

      const entries = await claim()

      vi.advanceTimersByTime(TTL_MS - 1)

      // When:
      await sut.extend({
        ids: entries.map(({ id }) => id),
        key,
        ttl_ms: TTL_MS,
      })
      vi.advanceTimersByTime(TTL_MS - 1)

      // Then:
      await expect(claim()).resolves.toEqual([])
    })

  })

  describe('ack', () => {

    it('should let the key take new entries once emptied', async () => {
      // Given: every entry acknowledged
      await push()

      const entries = await claim()

      await sut.ack({
        ids: entries.map(({ id }) => id),
        key,
      })

      // When:
      const next = faker.string.alpha(10)

      await push(next)

      // Then:
      await expect(claim()).resolves.toEqual([expect.objectContaining({ value: next })])
    })

  })

  describe('when keys differ only by id', () => {

    it('should keep a missing id apart from an empty one', async () => {
      // Given:
      await sut.push({
        key: {
          id: '',
          name: key.name,
        },
        values: [value],
      })

      // Then:
      await expect(claim()).resolves.toEqual([])
    })

  })

})
