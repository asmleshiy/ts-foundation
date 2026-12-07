
import { RateStore, RateTakeResult, StoreKey } from '@ts-foundation/core/stores'
import { sleep } from '@ts-foundation/core/utils'
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import { freshKey, StoreFactory } from './key'

const LIMIT = 3
const PER_MS = 200

/**
 * @description The `RateStore` contract: run it from a spec with a factory for the store under test.
 */
export const describeRateStoreContract = (name: string, factory: StoreFactory<RateStore>): void => {
  describe(`${ name } (RateStore contract)`, () => {

    let sut: RateStore

    let key: StoreKey

    const take = (): Promise<RateTakeResult> => sut.take({
      key,
      limit: LIMIT,
      per_ms: PER_MS,
    })

    const fill = async (): Promise<void> => {
      await take()
      await take()
      await take()
    }

    beforeEach(async () => {
      sut = await factory()
      key = freshKey()
    })

    describe('when fewer than limit starts fall in the window', () => {

      it('should allow the start', async () => {
        await expect(take()).resolves.toEqual({
          allowed: true,
          retry_in_ms: 0,
        })
      })

    })

    describe('when the window is full', () => {

      it('should deny the start with a wait no longer than per_ms', async () => {
        // Given:
        await fill()

        // When:
        const result = await take()

        // Then:
        expect(result.allowed).toBe(false)
        expect(result.retry_in_ms).toBeGreaterThan(0)
        expect(result.retry_in_ms).toBeLessThanOrEqual(PER_MS)
      })

      it('should allow a start once the window passed', async () => {
        // Given:
        await fill()

        // When:
        await sleep(PER_MS * 1.5)

        // Then:
        await expect(take()).resolves.toEqual(expect.objectContaining({ allowed: true }))
      })

      it('should allow a start once retry_in_ms has passed', async () => {
        // Given:
        await fill()

        const { retry_in_ms } = await take()

        // When:
        await sleep(retry_in_ms + 10)

        // Then:
        await expect(take()).resolves.toEqual(expect.objectContaining({ allowed: true }))
      })

      it('should NOT record a denied start', async () => {
        // Given: two starts at 0, one at 0.4 per_ms, a denied start at 0.5 per_ms
        await take()
        await take()
        await sleep(PER_MS * 0.4)
        await take()
        await sleep(PER_MS * 0.1)
        await take()

        // When: the first two left; a recorded denied start would still be in the window
        await sleep(PER_MS * 0.7)

        const results = [await take(), await take()]

        // Then: two more starts fit
        expect(results).toEqual([
          expect.objectContaining({ allowed: true }),
          expect.objectContaining({ allowed: true }),
        ])
      })

    })

    describe('when starts run in parallel', () => {

      it('should allow exactly limit of them', async () => {
        // When:
        const results = await Promise.all(Array.from({ length: LIMIT * 3 }, () => take()))

        // Then:
        expect(results.filter(({ allowed }) => allowed)).toHaveLength(LIMIT)
      })

    })

    describe('when another key is used', () => {

      it('should count it on its own', async () => {
        // Given:
        await fill()

        // When:
        const result = await sut.take({
          key: freshKey(),
          limit: LIMIT,
          per_ms: PER_MS,
        })

        // Then:
        expect(result.allowed).toBe(true)
      })

    })

  })
}
