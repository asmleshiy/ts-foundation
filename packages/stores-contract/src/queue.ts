import { faker } from '@faker-js/faker'
import { QueueEntry, QueueStore, StoreKey } from '@ts-foundation/core/stores'
import { sleep } from '@ts-foundation/core/utils'
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import { freshKey, StoreFactory } from './key'

const TTL_MS = 200
const LIMIT = 10

/**
 * @description The `QueueStore` contract: run it from a spec with a factory for the store under test.
 */
export const describeQueueStoreContract = (name: string, factory: StoreFactory<QueueStore>): void => {
  describe(`${ name } (QueueStore contract)`, () => {

    let sut: QueueStore

    let key: StoreKey
    let values: string[]

    const push = (pushed: string[] = values): Promise<void> => sut.push({
      key,
      values: pushed,
    })

    const claim = (limit: number = LIMIT): Promise<QueueEntry[]> => sut.claim({
      key,
      limit,
      ttl_ms: TTL_MS,
    })

    const idsOf = (entries: QueueEntry[]): string[] => entries.map(({ id }) => id)

    beforeEach(async () => {
      sut = await factory()
      key = freshKey()
      values = faker.helpers.multiple(() => faker.string.alpha(10), { count: 3 })
    })

    describe('push and claim', () => {

      it('should claim the pushed values in order', async () => {
        // Given:
        await push()

        // When:
        const entries = await claim()

        // Then:
        expect(entries.map(({ value }) => value)).toEqual(values)
      })

      it('should give each entry its own id', async () => {
        // Given:
        await push()

        // When:
        const entries = await claim()

        // Then:
        expect(new Set(idsOf(entries)).size).toBe(values.length)
      })

      it('should claim older pushes first', async () => {
        // Given:
        const later = faker.string.alpha(10)

        await push()
        await push([later])

        // When:
        const entries = await claim()

        // Then:
        expect(entries.at(-1)?.value).toBe(later)
      })

      it('should claim at most limit entries', async () => {
        // Given:
        await push()

        // Then:
        await expect(claim(2)).resolves.toHaveLength(2)
      })

      it('should return no entries for an empty queue', async () => {
        await expect(claim()).resolves.toEqual([])
      })

      it('should NOT claim the entries of another key', async () => {
        // Given:
        await sut.push({
          key: freshKey(),
          values,
        })

        // Then:
        await expect(claim()).resolves.toEqual([])
      })

    })

    describe('claim', () => {

      it('should NOT return entries while they are claimed', async () => {
        // Given:
        await push()
        await claim()

        // Then:
        await expect(claim()).resolves.toEqual([])
      })

      it('should return entries again once their claim expired', async () => {
        // Given:
        await push()

        const first = await claim()

        // When:
        await sleep(TTL_MS * 1.5)

        const second = await claim()

        // Then:
        expect(idsOf(second)).toEqual(idsOf(first))
      })

      it('should claim at most limit entries, expired and new together', async () => {
        // Given: one entry claimed and expired, two new ones
        await push()
        await claim(1)
        await sleep(TTL_MS * 1.5)

        // When:
        const entries = await claim(2)

        // Then:
        expect(entries).toHaveLength(2)
      })

      it('should never give one entry to parallel claims', async () => {
        // Given:
        await push(faker.helpers.multiple(() => faker.string.alpha(10), { count: 10 }))

        // When:
        const claims = await Promise.all([claim(3), claim(3), claim(3), claim(3), claim(3)])

        // Then:
        const ids = claims.flatMap(idsOf)

        expect(ids).toHaveLength(10)
        expect(new Set(ids).size).toBe(10)
      })

    })

    describe('extend', () => {

      it('should keep the entries claimed ttl_ms from now', async () => {
        // Given: a claim past half its ttl
        await push()

        const entries = await claim()

        await sleep(TTL_MS / 2)

        // When:
        await sut.extend({
          ids: idsOf(entries),
          key,
          ttl_ms: TTL_MS,
        })
        await sleep(TTL_MS * 0.75)

        // Then: still claimed past the first expiry
        await expect(claim()).resolves.toEqual([])
      })

      it('should skip acknowledged entries', async () => {
        // Given:
        await push()

        const entries = await claim()

        await sut.ack({
          ids: idsOf(entries),
          key,
        })

        // When:
        await sut.extend({
          ids: idsOf(entries),
          key,
          ttl_ms: TTL_MS,
        })
        await sleep(TTL_MS * 1.5)

        // Then:
        await expect(claim()).resolves.toEqual([])
      })

    })

    describe('ack', () => {

      it('should remove the entries', async () => {
        // Given:
        await push()

        const entries = await claim()

        // When:
        await sut.ack({
          ids: idsOf(entries),
          key,
        })
        await sleep(TTL_MS * 1.5)

        // Then:
        await expect(claim()).resolves.toEqual([])
      })

      it('should keep the entries it was not given', async () => {
        // Given:
        await push()

        const [first, ...rest] = await claim()

        // When:
        await sut.ack({
          ids: idsOf(rest),
          key,
        })
        await sleep(TTL_MS * 1.5)

        // Then:
        await expect(claim()).resolves.toEqual([first])
      })

      it('should resolve for a missing entry', async () => {
        await expect(sut.ack({
          ids: [faker.string.uuid()],
          key,
        })).resolves.toBeUndefined()
      })

    })

  })
}
