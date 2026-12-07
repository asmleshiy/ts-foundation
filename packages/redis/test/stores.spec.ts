import { faker } from '@faker-js/faker'
import { Broadcast, Fn } from '@ts-foundation/core/decorators'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { BusSubscribeArgs, BusUnsubscribe, StoreKey } from '@ts-foundation/core/stores'
import { sleep } from '@ts-foundation/core/utils'
import {
  describeBusStoreContract,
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
  RedisBusStore,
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
const CLAIM_TTL_MS = 300
const POLL_MS = 100
const SETTLE_MS = 300
const SLOW_MS = 10_000
const WAKE_MS = 1_000

describe.each(REDIS_TARGETS)('Redis stores on %s', (_name, start) => {

  let redis: StartedRedis
  let bus: RedisBusStore
  let prefix: string
  let key: StoreKey
  let value: string

  beforeAll(async () => {
    redis = await start()
    bus = new RedisBusStore({
      claim_ttl_ms: CLAIM_TTL_MS,
      client: redis.client,
      poll_ms: POLL_MS,
      subscriber: redis.subscriber,
    })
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

  describeBusStoreContract(RedisBusStore.name, () => bus, {
    deliver_ms: SETTLE_MS,
    redeliver_ms: CLAIM_TTL_MS + POLL_MS + SETTLE_MS,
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
      await expect(sut.get({ key })).resolves.toEqual({
        generation: '0',
        value,
      })
    })

    it('should keep the generation under <prefix>{<name>}:generation without expiry', async () => {
      // When:
      await sut.delete({ key })

      // Then:
      const generation = `${ prefix }{${ key.name }}:generation`

      await expect(redis.client.get(generation)).resolves.toBe('1')
      await expect(redis.client.pttl(generation)).resolves.toBe(-1)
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

  describe(RedisBusStore.name, () => {

    let channel: string
    let message: string
    let group: string
    let stops: BusUnsubscribe[]
    let gate: Promise<void>
    let release: () => void

    const slowStore = (args: { claim_ttl_ms?: number, poll_ms?: number }): RedisBusStore => new RedisBusStore({
      claim_ttl_ms: SLOW_MS,
      client: redis.client,
      poll_ms: SLOW_MS,
      subscriber: redis.subscriber,
      ...args,
    })

    const subscribe = async (store: RedisBusStore, args: Omit<BusSubscribeArgs, 'channel'>): Promise<BusUnsubscribe> => {
      const stop = await store.subscribe({
        channel,
        ...args,
      })

      stops.push(stop)

      return stop
    }

    beforeEach(() => {
      channel = `users.${ faker.string.alpha(10) }`
      message = faker.string.alpha(10)
      group = faker.string.alpha(10)
      stops = []
      gate = new Promise(resolve => { release = resolve })
    })

    afterEach(async () => {
      release()
      await Promise.all(stops.map(stop => stop()))
      vi.restoreAllMocks()
    })

    describe('when a group listener has concurrency', () => {

      let releases: Array<() => void>
      let handler: ReturnType<typeof vi.fn<(message: string) => Promise<void>>>

      const pendingOf = async (): Promise<number> => {
        const [count] = await redis.client.call('XPENDING', `broadcast:{${ channel }}:stream`, group) as [number]

        return count
      }

      beforeEach(() => {
        releases = []
        handler = vi.fn(async () => new Promise<void>(resolve => {
          releases.push(resolve)
        }))
        TsFoundation.setStore({ bus: slowStore({ poll_ms: POLL_MS }) })
      })

      afterEach(async () => {
        releases.forEach(resolve => resolve())
        await TsFoundation.dispose()
        TsFoundation.reset()
      })

      it('should hand each member its own message and acknowledge it once its own handler settles', async () => {
        // Given:
        const messages = [faker.string.alpha(10), faker.string.alpha(10)]
        const broadcast = Broadcast.channel<string>(channel)
        const publish = Fn.Broadcast({ channel: broadcast })(async (next: string): Promise<string> => next)

        Fn.BroadcastListener({
          channel: broadcast,
          concurrency: messages.length,
          group,
        })(handler)
        await sleep(SETTLE_MS)
        await Promise.all(messages.map(async next => publish(next)))
        await vi.waitFor(() => expect(handler).toHaveBeenCalledTimes(messages.length), { timeout: WAKE_MS })

        expect(handler.mock.calls.map(([next]) => next)).toEqual(expect.arrayContaining(messages))
        expect(await pendingOf()).toBe(messages.length)

        // When:
        releases[0]?.()

        // Then:
        await vi.waitFor(async () => expect(await pendingOf()).toBe(1), { timeout: WAKE_MS })

        releases[1]?.()
        await vi.waitFor(async () => expect(await pendingOf()).toBe(0), { timeout: WAKE_MS })
      })

    })

    it('should wake a subscription at once on a publish', async () => {
      // Given:
      const handler = vi.fn()
      const sut = slowStore({})

      await subscribe(sut, { handler })
      await sleep(SETTLE_MS)

      // When:
      await sut.publish({
        channel,
        message,
      })

      // Then:
      await vi.waitFor(() => expect(handler).toHaveBeenCalledExactlyOnceWith(message), { timeout: WAKE_MS })
    })

    it('should hand the message of a stopped group subscription over at once', async () => {
      // Given:
      const handler = vi.fn()
      const sut = slowStore({ poll_ms: POLL_MS })
      const stop = await subscribe(sut, {
        group,
        handler: () => gate,
      })

      await sut.publish({
        channel,
        message,
      })
      await sleep(SETTLE_MS)

      // When:
      await stop()
      await subscribe(sut, {
        group,
        handler,
      })

      // Then:
      await vi.waitFor(() => expect(handler).toHaveBeenCalledExactlyOnceWith(message), { timeout: WAKE_MS })
    })

    it('should keep the claim of a message while its handler runs', async () => {
      // Given:
      const handler = vi.fn()
      const sut = slowStore({
        claim_ttl_ms: CLAIM_TTL_MS,
        poll_ms: POLL_MS,
      })

      await subscribe(sut, {
        group,
        handler: () => gate,
      })
      await sut.publish({
        channel,
        message,
      })
      await sleep(SETTLE_MS)

      // When:
      await subscribe(sut, {
        group,
        handler,
      })
      await sleep(3 * CLAIM_TTL_MS)

      // Then:
      expect(handler).not.toHaveBeenCalled()
    })

    it('should leave a message handed over pending once the stopped handler settles', async () => {
      // Given:
      const sut = slowStore({ poll_ms: POLL_MS })
      const stop = await subscribe(sut, {
        group,
        handler: () => gate,
      })

      await sut.publish({
        channel,
        message,
      })
      await sleep(SETTLE_MS)
      await stop()
      await subscribe(sut, {
        group,
        handler: () => new Promise(() => undefined),
      })
      await sleep(SETTLE_MS)

      // When:
      release()
      await sleep(SETTLE_MS)

      // Then:
      const [count] = await redis.client.call('XPENDING', `broadcast:{${ channel }}:stream`, group) as [number]

      expect(count).toBe(1)
    })

    it('should unsubscribe once the last subscription of a channel stops', async () => {
      // Given:
      const unsubscribe = vi.spyOn(redis.subscriber, 'unsubscribe')
      const first = await subscribe(bus, { handler: vi.fn() })
      const second = await subscribe(bus, {
        group,
        handler: vi.fn(),
      })

      // When:
      await first()
      await second()

      // Then:
      expect(unsubscribe).toHaveBeenCalledExactlyOnceWith(`broadcast:{${ channel }}`)
    })

    it('should keep the messages in a stream under <namespace>:{<channel>}:stream', async () => {
      // When:
      await bus.publish({
        channel,
        message,
      })

      // Then:
      await expect(redis.client.xlen(`broadcast:{${ channel }}:stream`)).resolves.toBe(1)
    })

    it('should trim the stream to about max_length', async () => {
      // Given:
      const sut = new RedisBusStore({
        client: redis.client,
        max_length: 1,
        subscriber: redis.subscriber,
      })

      // When:
      await Promise.all(faker.helpers.multiple(() => sut.publish({
        channel,
        message,
      }), { count: 300 }))

      // Then:
      await expect(redis.client.xlen(`broadcast:{${ channel }}:stream`)).resolves.toBeLessThan(300)
    })

    it('should NOT deliver across namespaces', async () => {
      // Given:
      const handler = vi.fn()
      const other = new RedisBusStore({
        client: redis.client,
        namespace: 'staging',
        subscriber: redis.subscriber,
      })
      const stop = await bus.subscribe({
        channel,
        handler,
      })

      // When:
      await other.publish({
        channel,
        message,
      })
      await new Promise(resolve => { setTimeout(resolve, SETTLE_MS) })

      // Then:
      expect(handler).not.toHaveBeenCalled()
      await stop()
    })

  })

})
