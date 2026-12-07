import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { FailureInstance, StoreFailure, TypeFailure } from '../../exceptions'
import { MemoryLockStore } from '../../stores'
import {
  acquireLease,
  checkSharedKey,
  LeaseArgs,
  toStoreFailure,
} from '../lib/shared-lock'

const TTL_MS = 3_000
const EVERY_MS = TTL_MS / 3

describe(acquireLease.name, () => {

  let store: MemoryLockStore
  let args: LeaseArgs
  let error: Error

  const isFree = async (): Promise<boolean> => {
    const token = await store.acquire({
      key: { name: args.shared },
      ttl_ms: TTL_MS,
    })

    return token !== undefined
  }

  beforeEach(() => {
    vi.useFakeTimers()
    store = new MemoryLockStore()
    error = new Error(faker.lorem.word())
    args = {
      decorator: 'Method.Single',
      method: faker.word.noun(),
      shared: faker.string.alpha(10),
      store,
      ttl_ms: TTL_MS,
    }
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('when the key is free', () => {

    it('should hold the lock', async () => {
      // When:
      await acquireLease(args)

      // Then:
      await expect(isFree()).resolves.toBe(false)
    })

    it('should renew the lock beyond ttl_ms while held', async () => {
      // Given:
      await acquireLease(args)

      // When:
      await vi.advanceTimersByTimeAsync(TTL_MS * 2)

      // Then:
      await expect(isFree()).resolves.toBe(false)
    })

  })

  describe('when the key is held', () => {

    it('should resolve to undefined', async () => {
      // Given:
      await acquireLease(args)

      // When:
      const sut = await acquireLease(args)

      // Then:
      expect(sut).toBeUndefined()
    })

  })

  describe('when released', () => {

    it('should free the key', async () => {
      // Given:
      const lease = await acquireLease(args)

      // When:
      await lease?.release()

      // Then:
      await expect(isFree()).resolves.toBe(true)
    })

    it('should stop the renewal', async () => {
      // Given:
      const extend = vi.spyOn(store, 'extend')
      const lease = await acquireLease(args)

      // When:
      await lease?.release()
      await vi.advanceTimersByTimeAsync(TTL_MS)

      // Then:
      expect(extend).not.toHaveBeenCalled()
    })

    it('should NOT renew again when released during a renewal', async () => {
      // Given: a renewal in flight
      let resolve: (kept: boolean) => void = () => undefined

      const promise = new Promise<boolean>(settle => { resolve = settle })
      const extend = vi.spyOn(store, 'extend').mockReturnValueOnce(promise)
      const lease = await acquireLease(args)

      await vi.advanceTimersByTimeAsync(EVERY_MS)

      // When:
      await lease?.release()
      resolve(true)
      await vi.advanceTimersByTimeAsync(TTL_MS)

      // Then:
      expect(extend).toHaveBeenCalledOnce()
    })

  })

  describe('when the lease is lost', () => {

    it('should stop the renewal once extend returns false', async () => {
      // Given:
      const extend = vi.spyOn(store, 'extend').mockResolvedValue(false)

      await acquireLease(args)

      // When:
      await vi.advanceTimersByTimeAsync(TTL_MS * 2)

      // Then:
      expect(extend).toHaveBeenCalledOnce()
    })

    it('should retry a failing extend until ttl_ms has passed since the last renewal', async () => {
      // Given:
      const extend = vi.spyOn(store, 'extend').mockRejectedValue(error)

      await acquireLease(args)

      // When:
      await vi.advanceTimersByTimeAsync(TTL_MS * 2)

      // Then: failures at 1/3, 2/3 and 3/3 of ttl_ms, then no more
      expect(extend).toHaveBeenCalledTimes(3)
    })

  })

  describe('when the store fails', () => {

    it('should throw StoreFailure with the store error as its cause on acquire', async () => {
      // Given:
      vi.spyOn(store, 'acquire').mockRejectedValue(error)

      // When:
      const sut = acquireLease(args)

      // Then:
      await expect(sut).rejects.toMatchObject({
        cause: error,
        method: args.method,
        sender: args.decorator,
      })
      await expect(sut).rejects.toBeInstanceOf(StoreFailure)
    })

    it('should ignore an error on release', async () => {
      // Given:
      vi.spyOn(store, 'release').mockRejectedValue(error)

      const lease = await acquireLease(args)

      // When:
      const sut = lease?.release()

      // Then:
      await expect(sut).resolves.toBeUndefined()
    })

  })

})

describe(toStoreFailure.name, () => {

  it('should name the decorator and the shared key', () => {
    // Given:
    const shared = faker.string.alpha(10)

    // When:
    const sut = toStoreFailure({
      cause: new Error(faker.lorem.word()),
      decorator: 'Method.Single',
      method: faker.word.noun(),
      shared,
    })

    // Then:
    expect(sut.message).toBe(`Method.Single({ shared: '${ shared }' }): the store failed`)
  })

  it('should be caught as a FailureInstance', () => {
    // When:
    const sut = toStoreFailure({
      cause: new Error(faker.lorem.word()),
      decorator: 'Method.Single',
      method: faker.word.noun(),
      shared: faker.string.alpha(10),
    })

    // Then:
    expect(sut).toBeInstanceOf(FailureInstance)
  })

})

describe(checkSharedKey.name, () => {

  it.each(['accounts.find', 'billing:report'])('should accept %s', shared => {
    expect(() => checkSharedKey('Method.Single', shared)).not.toThrow()
  })

  it.each<[string, unknown]>([
    ['an empty key', ''],
    ['a key with {', 'accounts{find'],
    ['a key with }', 'accounts}find'],
    ['a key that is not a string', 1],
  ])('should throw TypeFailure for %s', (_name, shared) => {
    expect(() => checkSharedKey('Method.Single', shared)).toThrow(TypeFailure)
  })

})
