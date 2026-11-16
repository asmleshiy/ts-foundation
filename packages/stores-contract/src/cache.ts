import { faker } from '@faker-js/faker'
import { CacheStore, StoreKey } from '@ts-foundation/core/stores'
import { sleep } from '@ts-foundation/core/utils'
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import { freshKey, StoreFactory } from './key'

const TTL_MS = 100

/**
 * @description The `CacheStore` contract: run it from a spec with a factory for the store under test.
 */
export const describeCacheStoreContract = (name: string, factory: StoreFactory<CacheStore>): void => {
  describe(`${ name } (CacheStore contract)`, () => {

    let sut: CacheStore

    let key: StoreKey
    let value: string

    beforeEach(async () => {
      sut = await factory()
      key = freshKey()
      value = faker.lorem.sentence()
    })

    describe('get', () => {

      it('should return the value last set', async () => {
        // Given:
        await sut.set({
          key,
          value: faker.lorem.word(),
        })
        await sut.set({
          key,
          value,
        })

        // Then:
        await expect(sut.get({ key })).resolves.toBe(value)
      })

      it('should return undefined for a missing key', async () => {
        await expect(sut.get({ key })).resolves.toBeUndefined()
      })

      it.each([
        ['another id', { id: faker.string.uuid() }],
        ['an empty id', { id: '' }],
        ['no id', { id: undefined }],
      ])('should keep a key with %s apart', async (_, change) => {
        // Given:
        await sut.set({
          key,
          value,
        })

        // Then:
        await expect(sut.get({ key: { ...key, ...change } })).resolves.toBeUndefined()
      })

    })

    describe('set with ttl_ms', () => {

      it('should keep the value before ttl_ms and drop it after', async () => {
        // Given:
        await sut.set({
          key,
          ttl_ms: TTL_MS,
          value,
        })

        // Then:
        await expect(sut.get({ key })).resolves.toBe(value)

        await sleep(TTL_MS * 2)
        await expect(sut.get({ key })).resolves.toBeUndefined()
      })

    })

    describe('set without ttl_ms', () => {

      it('should keep the value', async () => {
        // Given:
        await sut.set({
          key,
          value,
        })

        // When:
        await sleep(TTL_MS * 2)

        // Then:
        await expect(sut.get({ key })).resolves.toBe(value)
      })

    })

    describe('delete', () => {

      it('should remove the value', async () => {
        // Given:
        await sut.set({
          key,
          value,
        })

        // When:
        await sut.delete({ key })

        // Then:
        await expect(sut.get({ key })).resolves.toBeUndefined()
      })

      it('should resolve for a missing key', async () => {
        await expect(sut.delete({ key })).resolves.toBeUndefined()
      })

    })

  })
}
