import { TypeFailure } from '@ts-foundation/core/exceptions'
import { Redis } from 'ioredis'
import {
  afterAll,
  describe,
  expect,
  it,
} from 'vitest'

import {
  RedisBusStore,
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

  describe(RedisBusStore.name, () => {

    it('should take a client and a subscriber', () => {
      expect(new RedisBusStore({
        client,
        subscriber: client,
      })).toBeInstanceOf(RedisBusStore)
    })

    it.each(['', 'broadcast{', 'broadcast}'])('should throw TypeFailure for the namespace \'%s\'', namespace => {
      expect(() => new RedisBusStore({
        client,
        namespace,
        subscriber: client,
      })).toThrow(TypeFailure)
    })

    it.each(['claim_ttl_ms', 'max_length', 'poll_ms'])('should throw TypeFailure for a %s of 0', field => {
      expect(() => new RedisBusStore({
        client,
        subscriber: client,
        [field]: 0,
      })).toThrow(TypeFailure)
    })

    it.each(['', 'users.{created}'])('should reject a publish on the channel \'%s\'', async channel => {
      // Given:
      const sut = new RedisBusStore({
        client,
        subscriber: client,
      })

      // Then:
      await expect(sut.publish({
        channel,
        message: 'message',
      })).rejects.toBeInstanceOf(TypeFailure)
    })

    it('should reject a subscription to an empty group', async () => {
      // Given:
      const sut = new RedisBusStore({
        client,
        subscriber: client,
      })

      // Then:
      await expect(sut.subscribe({
        channel: 'users.created',
        group: '',
        handler: () => undefined,
      })).rejects.toBeInstanceOf(TypeFailure)
    })

  })

})
