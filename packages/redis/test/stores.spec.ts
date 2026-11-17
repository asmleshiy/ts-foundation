import { faker } from '@faker-js/faker'
import { StoreKey } from '@ts-foundation/core/stores'
import {
  describeCacheStoreContract,
  describeLockStoreContract,
  describeQueueStoreContract,
  describeRateStoreContract,
} from '@ts-foundation/stores-contract'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  RedisCacheStore,
  RedisLockStore,
  RedisQueueStore,
  RedisRateStore,
} from '../src'

import {
  CONTAINER_TIMEOUT_MS,
  REDIS_TARGETS,
  StartedRedis,
} from './helpers/containers'

const TTL_MS = 5_000
const PER_MS = 5_000
const LIMIT = 3
const CLOCK_SLACK_MS = 5_000

describe.each(REDIS_TARGETS)('Redis stores on %s', (_name, start) => {

  let redis: StartedRedis
  let prefix: string
  let key: StoreKey
  let value: string

  beforeAll(async () => {
    redis = await start()
  }, CONTAINER_TIMEOUT_MS)

  afterAll(async () => {
    await redis.stop()
  })

  beforeEach(() => {
    prefix = `test-${ faker.string.alphanumeric(8) }:`
    key = {
      id: faker.string.uuid(),
      name: `accounts.${ faker.string.alpha(8) }`,
    }
    value = faker.string.alpha(10)
  })

  describeCacheStoreContract(RedisCacheStore.name, () => new RedisCacheStore({
    client: redis.client,
    prefix,
  }))

  describeLockStoreContract(RedisLockStore.name, () => new RedisLockStore({
    client: redis.client,
    prefix,
  }))

  describeQueueStoreContract(RedisQueueStore.name, () => new RedisQueueStore({
    client: redis.client,
    prefix,
  }))

  describeRateStoreContract(RedisRateStore.name, () => new RedisRateStore({
    client: redis.client,
    prefix,
  }))

  describe(RedisCacheStore.name, () => {

    let sut: RedisCacheStore

    beforeEach(() => {
      sut = new RedisCacheStore({
        client: redis.client,
        prefix,
      })
    })

    it('should keep a value under <prefix>{<name>}:cache:<id>', async () => {
      // When:
      await sut.set({
        key,
        value,
      })

      // Then:
      await expect(redis.client.get(`${ prefix }{${ key.name }}:cache:${ key.id }`)).resolves.toBe(value)
    })

    it('should set no expiry without ttl_ms', async () => {
      // When:
      await sut.set({
        key,
        value,
      })

      // Then:
      await expect(redis.client.pttl(`${ prefix }{${ key.name }}:cache:${ key.id }`)).resolves.toBe(-1)
    })

    it('should round a fractional ttl_ms up', async () => {
      // When:
      await sut.set({
        key,
        ttl_ms: TTL_MS - 0.5,
        value,
      })

      // Then:
      await expect(sut.get({ key })).resolves.toBe(value)
    })

  })

  describe(RedisLockStore.name, () => {

    let sut: RedisLockStore

    beforeEach(() => {
      sut = new RedisLockStore({
        client: redis.client,
        prefix,
      })
    })

    it('should keep the token under <prefix>{<name>}:lock:<id> for ttl_ms', async () => {
      // When:
      const token = await sut.acquire({
        key,
        ttl_ms: TTL_MS,
      })

      // Then:
      await expect(redis.client.get(`${ prefix }{${ key.name }}:lock:${ key.id }`)).resolves.toBe(token)
      await expect(redis.client.pttl(`${ prefix }{${ key.name }}:lock:${ key.id }`)).resolves.toBeGreaterThan(TTL_MS - 1_000)
    })

  })

  describe(RedisRateStore.name, () => {

    let sut: RedisRateStore

    const take = (limit: number = LIMIT) => sut.take({
      key,
      limit,
      per_ms: PER_MS,
    })

    beforeEach(() => {
      sut = new RedisRateStore({
        client: redis.client,
        prefix,
      })
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('should keep the starts in a sorted set under <prefix>{<name>}:rate:<id> for per_ms', async () => {
      // When:
      await take()
      await take()

      // Then:
      await expect(redis.client.zcard(`${ prefix }{${ key.name }}:rate:${ key.id }`)).resolves.toBe(2)
      await expect(redis.client.pttl(`${ prefix }{${ key.name }}:rate:${ key.id }`)).resolves.toBeGreaterThan(PER_MS - 1_000)
    })

    it('should time the starts by the server clock, not the process clock', async () => {
      // Given: the process clock is years behind
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2000-01-01'))

      // When:
      await take()

      // Then:
      const [seconds] = await redis.client.time()
      const [, score] = await redis.client.zrange(`${ prefix }{${ key.name }}:rate:${ key.id }`, '0', '0', 'WITHSCORES')
      const serverMs = Number(seconds) * 1_000

      expect(Number(score)).toBeGreaterThan(serverMs - CLOCK_SLACK_MS)
    })

    it('should deny with retry_in_ms of per_ms for a zero limit', async () => {
      await expect(take(0)).resolves.toEqual({
        allowed: false,
        retry_in_ms: PER_MS,
      })
    })

  })

  describe(RedisQueueStore.name, () => {

    let sut: RedisQueueStore

    const stream = (): string => `${ prefix }{${ key.name }}:queue:${ key.id }`

    beforeEach(() => {
      sut = new RedisQueueStore({
        client: redis.client,
        prefix,
      })
    })

    it('should keep the entries in a stream under <prefix>{<name>}:queue:<id>', async () => {
      // When:
      await sut.push({
        key,
        values: [value, value],
      })

      // Then:
      await expect(redis.client.xlen(stream())).resolves.toBe(2)
    })

    it('should delete the entries it acknowledges', async () => {
      // Given:
      await sut.push({
        key,
        values: [value],
      })

      const entries = await sut.claim({
        key,
        limit: LIMIT,
        ttl_ms: TTL_MS,
      })

      // When:
      await sut.ack({
        ids: entries.map(({ id }) => id),
        key,
      })

      // Then:
      await expect(redis.client.xlen(stream())).resolves.toBe(0)
    })

    it('should let another adapter claim entries whose claim expired', async () => {
      // Given: a claim of 100 ms, then idle past it
      await sut.push({
        key,
        values: [value],
      })
      await sut.claim({
        key,
        limit: LIMIT,
        ttl_ms: 100,
      })
      await new Promise(resolve => { setTimeout(resolve, 150) })

      // When:
      const other = new RedisQueueStore({
        client: redis.client,
        prefix,
      })
      const sut2 = await other.claim({
        key,
        limit: LIMIT,
        ttl_ms: 100,
      })

      // Then:
      expect(sut2).toEqual([expect.objectContaining({ value })])
    })

  })

})
