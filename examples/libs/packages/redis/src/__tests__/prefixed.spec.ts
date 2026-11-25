import { faker } from '@faker-js/faker'
import { StoreKey } from '@ts-foundation/core/stores'
import {
  RedisBusStore,
  RedisCacheStore,
  RedisLockStore,
  RedisQueueStore,
  RedisRateStore,
} from '@ts-foundation/redis'
import {
  describeBusStoreContract,
  describeCacheStoreContract,
  describeLockStoreContract,
  describeQueueStoreContract,
  describeRateStoreContract,
} from '@ts-foundation/stores-contract'
import { Redis } from 'ioredis'
import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import { prefixedOf } from '../utils/prefixed'

const CLAIM_TTL_MS = 300
const POLL_MS = 100
const SETTLE_MS = 300
const STORE_PREFIX = 'stores:'
const TTL_MS = 5_000

const urlOf = (): string => (JSON.parse(process.env.REDIS_CONFIG_JSON ?? '{}') as { url: string }).url

/**
 * The library's Redis stores on a client of `prefixedOf`: every command they run, scripts and streams included, must
 * keep working with ioredis adding the prefix to its keys.
 */
describe('Redis stores on a prefixed client', () => {

  const raw = new Redis(urlOf())
  const subscriber = raw.duplicate()
  const root = `prefixed-${ faker.string.alphanumeric(8) }:`
  const client = prefixedOf({
    client: raw,
    prefix: root,
  })
  const bus = new RedisBusStore({
    claim_ttl_ms: CLAIM_TTL_MS,
    client,
    poll_ms: POLL_MS,
    subscriber: prefixedOf({
      client: subscriber,
      prefix: root,
    }),
  })

  afterAll(() => {
    raw.disconnect()
    subscriber.disconnect()
  })

  describeBusStoreContract(RedisBusStore.name, () => bus, {
    deliver_ms: SETTLE_MS,
    redeliver_ms: CLAIM_TTL_MS + POLL_MS + SETTLE_MS,
  })

  describeCacheStoreContract(RedisCacheStore.name, () => new RedisCacheStore({
    client,
    prefix: STORE_PREFIX,
  }))

  describeLockStoreContract(RedisLockStore.name, () => new RedisLockStore({
    client,
    prefix: STORE_PREFIX,
  }))

  describeQueueStoreContract(RedisQueueStore.name, () => new RedisQueueStore({
    client,
    prefix: STORE_PREFIX,
  }))

  describeRateStoreContract(RedisRateStore.name, () => new RedisRateStore({
    client,
    prefix: STORE_PREFIX,
  }))

  describe('when a store writes a key', () => {

    let key: StoreKey

    beforeEach(() => {
      key = {
        id: faker.string.uuid(),
        name: `prefixed.${ faker.string.alpha(8) }`,
      }
    })

    it('should keep the cache under the client\'s prefix', async () => {
      // Given:
      const sut = new RedisCacheStore({
        client,
        prefix: STORE_PREFIX,
      })

      // When:
      await sut.set({
        key,
        value: 'value',
      })

      // Then:
      expect(await raw.get(`${ root }${ STORE_PREFIX }{${ key.name }}:cache:${ key.id }`)).toBe('value')
    })

    it('should keep a lock, taken by a script, under the client\'s prefix', async () => {
      // Given:
      const sut = new RedisLockStore({
        client,
        prefix: STORE_PREFIX,
      })
      const token = await sut.acquire({
        key,
        ttl_ms: TTL_MS,
      })

      // When:
      await sut.extend({
        key,
        token: token ?? '',
        ttl_ms: 2 * TTL_MS,
      })

      // Then:
      expect(await raw.get(`${ root }${ STORE_PREFIX }{${ key.name }}:lock:${ key.id }`)).toBe(token)
      expect(await raw.pttl(`${ root }${ STORE_PREFIX }{${ key.name }}:lock:${ key.id }`)).toBeGreaterThan(TTL_MS)
    })

  })

})
