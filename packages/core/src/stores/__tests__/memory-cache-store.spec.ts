import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { MemoryCacheStore, StoreKey } from '..'

const TTL_MS = 1_000

describe(MemoryCacheStore.name, () => {

  let sut: MemoryCacheStore

  let key: StoreKey
  let value: string

  beforeEach(() => {
    vi.useFakeTimers()
    sut = new MemoryCacheStore()
    key = {
      id: faker.string.alpha(10),
      name: faker.string.alpha(10),
    }
    value = faker.lorem.sentence()
  })

  afterEach(() => {
    vi.useRealTimers()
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
      ['another id', { id: 'other' }],
      ['an empty id', { id: '' }],
      ['no id', { id: undefined }],
    ])('should keep a key with %s apart', async (_, change) => {
      // Given:
      await sut.set({
        key,
        value,
      })

      // Then:
      await expect(sut.get({
        key: {
          ...key,
          ...change,
        },
      })).resolves.toEqual({ generation: '0' })
    })

  })

  describe('when ttl_ms is set', () => {

    beforeEach(async () => {
      await sut.set({
        key,
        ttl_ms: TTL_MS,
        value,
      })
    })

    it('should keep the value until ttl_ms has passed', async () => {
      // When:
      vi.advanceTimersByTime(TTL_MS - 1)

      // Then:
      await expect(sut.get({ key })).resolves.toEqual({
        generation: '0',
        value,
      })
    })

    it('should expire the value once ttl_ms has passed', async () => {
      // When:
      vi.advanceTimersByTime(TTL_MS)

      // Then:
      await expect(sut.get({ key })).resolves.toEqual({ generation: '0' })
    })

  })

  describe('when ttl_ms is not set', () => {

    it('should never expire the value', async () => {
      // Given:
      await sut.set({
        key,
        value,
      })

      // When:
      vi.advanceTimersByTime(TTL_MS * 1_000)

      // Then:
      await expect(sut.get({ key })).resolves.toEqual({
        generation: '0',
        value,
      })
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

      // Then: the generation of the name advanced
      await expect(sut.get({ key })).resolves.toEqual({ generation: '1' })
    })

    it('should resolve for a missing key', async () => {
      await expect(sut.delete({ key })).resolves.toBeUndefined()
    })

  })

})
