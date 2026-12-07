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

    const valueOf = async (of: StoreKey): Promise<string | undefined> => (await sut.get({ key: of })).value

    const generationOf = async (of: StoreKey): Promise<string> => (await sut.get({ key: of })).generation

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
        await expect(sut.get({ key })).resolves.toEqual({
          generation: '0',
          value,
        })
      })

      it('should return no value for a missing key', async () => {
        await expect(sut.get({ key })).resolves.toEqual({ generation: '0' })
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
        await expect(valueOf({
          ...key,
          ...change,
        })).resolves.toBeUndefined()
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
        await expect(valueOf(key)).resolves.toBe(value)

        await sleep(TTL_MS * 2)
        await expect(valueOf(key)).resolves.toBeUndefined()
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
        await expect(valueOf(key)).resolves.toBe(value)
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
        await expect(valueOf(key)).resolves.toBeUndefined()
      })

      it('should resolve for a missing key', async () => {
        await expect(sut.delete({ key })).resolves.toBeUndefined()
      })

    })

    describe('generation', () => {

      it('should advance on delete', async () => {
        // Given:
        const before = await generationOf(key)

        // When:
        await sut.delete({ key })

        // Then:
        await expect(generationOf(key)).resolves.not.toBe(before)
      })

      it('should advance for every id of the name', async () => {
        // Given:
        const before = await generationOf(key)

        // When:
        await sut.delete({
          key: {
            id: faker.string.uuid(),
            name: key.name,
          },
        })

        // Then:
        await expect(generationOf(key)).resolves.not.toBe(before)
      })

      it('should keep apart another name', async () => {
        // When:
        await sut.delete({ key: freshKey() })

        // Then:
        await expect(generationOf(key)).resolves.toBe('0')
      })

    })

    describe('set with generation', () => {

      it('should write while the generation is current', async () => {
        // Given:
        await sut.delete({ key })

        const generation = await generationOf(key)

        // When:
        const written = await sut.set({
          generation,
          key,
          value,
        })

        // Then:
        expect(written).toBe(true)
        await expect(valueOf(key)).resolves.toBe(value)
      })

      it('should not write once a delete advanced the generation', async () => {
        // Given: a run read the generation, then the key was deleted
        const generation = await generationOf(key)

        await sut.delete({ key })

        // When:
        const written = await sut.set({
          generation,
          key,
          ttl_ms: TTL_MS,
          value,
        })

        // Then:
        expect(written).toBe(false)
        await expect(valueOf(key)).resolves.toBeUndefined()
      })

      it('should keep the value a stale write meets', async () => {
        // Given: a value set after the delete
        const generation = await generationOf(key)

        await sut.delete({ key })
        await sut.set({
          key,
          value,
        })

        // When:
        await sut.set({
          generation,
          key,
          value: faker.lorem.word(),
        })

        // Then:
        await expect(valueOf(key)).resolves.toBe(value)
      })

    })

    describe('set without generation', () => {

      it('should write after a delete', async () => {
        // Given:
        await sut.delete({ key })

        // When:
        const written = await sut.set({
          key,
          value,
        })

        // Then:
        expect(written).toBe(true)
        await expect(valueOf(key)).resolves.toBe(value)
      })

    })

  })
}
