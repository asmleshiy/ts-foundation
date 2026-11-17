import { TypeFailure } from '@ts-foundation/core/exceptions'
import { Redis } from 'ioredis'
import {
  afterAll,
  describe,
  expect,
  it,
} from 'vitest'

import {
  RedisCacheStore,
  RedisLockStore,
  RedisQueueStore,
  RedisRateStore,
  redisStores,
} from '..'

describe('Redis stores', () => {

  const client = new Redis({ lazyConnect: true })

  afterAll(() => {
    client.disconnect()
  })

  describe.each([
    [RedisCacheStore.name, RedisCacheStore],
    [RedisLockStore.name, RedisLockStore],
    [RedisQueueStore.name, RedisQueueStore],
    [RedisRateStore.name, RedisRateStore],
  ])('%s', (_name, Store) => {

    it('should take a prefix', () => {
      expect(new Store({
        client,
        prefix: 'billing:',
      })).toBeInstanceOf(Store)
    })

    it.each(['', 'billing{', 'billing}'])('should throw TypeFailure for the prefix \'%s\'', prefix => {
      expect(() => new Store({
        client,
        prefix,
      })).toThrow(TypeFailure)
    })

  })

  describe(redisStores.name, () => {

    it('should build every store on one client and prefix', () => {
      // When:
      const sut = redisStores({
        client,
        prefix: 'billing:',
      })

      // Then:
      expect(sut).toEqual({
        cache: expect.any(RedisCacheStore),
        lock: expect.any(RedisLockStore),
        queue: expect.any(RedisQueueStore),
        rate: expect.any(RedisRateStore),
      })
    })

  })

})
