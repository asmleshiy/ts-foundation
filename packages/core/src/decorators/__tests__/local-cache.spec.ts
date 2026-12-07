import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import { StoreFailure } from '../../exceptions'
import { TsFoundation, TsFoundationScope } from '../../lifecycle'
import { BusStore, MemoryBusStore } from '../../stores'
import {
  clearLocal,
  LocalCache,
  localCaches,
  publishClear,
} from '../lib/local-cache'

type LocalCacheModule = {
  localCaches: typeof localCaches
}

type CacheArgs = {
  keyed?: boolean
  name?: string
  ttl?: number
}

const SWEEP_MS = 60_000

describe('local caches', () => {

  let scope: TsFoundationScope
  let name: string
  let value: string

  /**
   * Another copy of the package, as another process holds it: its own registry and sender id.
   */
  let other: LocalCacheModule

  const cacheOf = ({ keyed = false, name: named, ttl = Infinity }: CacheArgs, module = localCaches): LocalCache =>
    module({
      keyed,
      name: named,
      scope,
      ttl,
    })({})

  const cached = (cache: LocalCache, key: string): void => {
    cache.set(key, {
      cached_at: Date.now(),
      value,
    })
  }

  beforeAll(async () => {
    vi.resetModules()
    other = await import('../lib/local-cache')
  })

  beforeEach(() => {
    scope = TsFoundation.newScope({ name: faker.string.alpha(12) })
    name = faker.string.alpha(10)
    value = faker.string.alpha(10)
  })

  afterEach(async () => {
    await TsFoundation.dispose()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('the sweep', () => {

    beforeEach(() => {
      vi.useFakeTimers()
    })

    describe('when a cache has a ttl_ms', () => {

      it('should drop its expired results at the next sweep, without a call', () => {
        // Given:
        const cache = cacheOf({ ttl: 1_000 })

        cached(cache, 'k')

        // When:
        vi.advanceTimersByTime(SWEEP_MS)

        // Then:
        expect(cache.size).toBe(0)
      })

      it('should keep its fresh results', () => {
        // Given:
        const cache = cacheOf({ ttl: 2 * SWEEP_MS })

        cached(cache, 'k')

        // When:
        vi.advanceTimersByTime(SWEEP_MS)

        // Then:
        expect(cache.has('k')).toBe(true)
      })

      it('should keep a pending promise', () => {
        // Given:
        const cache = cacheOf({ ttl: 1_000 })

        cache.set('k', {
          cached_at: undefined,
          value: Promise.resolve(value),
        })

        // When:
        vi.advanceTimersByTime(SWEEP_MS)

        // Then:
        expect(cache.has('k')).toBe(true)
      })

      it('should sweep every_ms the scope sets', () => {
        // Given:
        scope.setCacheSweep({ every_ms: 1_000 })

        const cache = cacheOf({ ttl: 500 })

        cached(cache, 'k')

        // When:
        vi.advanceTimersByTime(1_000)

        // Then:
        expect(cache.size).toBe(0)
      })

    })

    describe('when the scope is disposed', () => {

      it('should stop sweeping', async () => {
        // Given:
        const cache = cacheOf({ ttl: 1_000 })

        cached(cache, 'k')

        // When:
        await TsFoundation.dispose(scope)
        vi.advanceTimersByTime(SWEEP_MS)

        // Then:
        expect(cache.has('k')).toBe(true)
        expect(vi.getTimerCount()).toBe(0)
      })

      it('should sweep again for a cache created after', async () => {
        // Given:
        cacheOf({ ttl: 1_000 })
        await TsFoundation.dispose(scope)

        const cache = cacheOf({ ttl: 1_000 })

        cached(cache, 'k')

        // When:
        vi.advanceTimersByTime(SWEEP_MS)

        // Then:
        expect(cache.size).toBe(0)
      })

    })

    describe('when a cache has no ttl_ms', () => {

      it('should start no timer', () => {
        // When:
        cacheOf({ name })

        // Then:
        expect(vi.getTimerCount()).toBe(0)
      })

    })

  })

  describe('clearLocal', () => {

    describe('when only a name is given', () => {

      it('should drop every result of every cache of the name', () => {
        // Given:
        const first = cacheOf({ name })
        const second = cacheOf({
          keyed: true,
          name,
        })

        cached(first, 'value')
        cached(second, 'a')
        cached(second, 'b')

        // When:
        clearLocal({
          id: undefined,
          name,
          scope,
        })

        // Then:
        expect(first.size + second.size).toBe(0)
      })

      it('should keep the caches of other names and other scopes', () => {
        // Given:
        const named = cacheOf({ name: faker.string.alpha(11) })

        cached(named, 'k')

        // When:
        clearLocal({
          id: undefined,
          name,
          scope,
        })
        clearLocal({
          id: undefined,
          name: faker.string.alpha(11),
          scope: TsFoundation.newScope({ name: faker.string.alpha(12) }),
        })

        // Then:
        expect(named.has('k')).toBe(true)
      })

    })

    describe('when an id is given', () => {

      it('should drop only that entry of the caches keyed by by', () => {
        // Given:
        const cache = cacheOf({
          keyed: true,
          name,
        })

        cached(cache, 'a')
        cached(cache, 'b')

        // When:
        clearLocal({
          id: 'a',
          name,
          scope,
        })

        // Then:
        expect([...cache.keys()]).toEqual(['b'])
      })

      it('should NOT drop a cache keyed by the arguments', () => {
        // Given:
        const cache = cacheOf({ name })

        cached(cache, 'a')

        // When:
        clearLocal({
          id: 'a',
          name,
          scope,
        })

        // Then:
        expect(cache.has('a')).toBe(true)
      })

    })

  })

  describe('publishClear', () => {

    let bus: MemoryBusStore

    beforeEach(() => {
      bus = new MemoryBusStore()
      scope.setStore({ bus })
    })

    describe('when another process holds a cache of the name', () => {

      it('should make it drop the results', async () => {
        // Given:
        const remote = cacheOf({ name }, other.localCaches)

        cached(remote, 'k')

        // When:
        await publishClear({
          id: undefined,
          name,
          scope,
        })

        // Then:
        await vi.waitFor(() => expect(remote.size).toBe(0))
      })

      it('should make it drop only the entry id', async () => {
        // Given:
        const remote = cacheOf({
          keyed: true,
          name,
        }, other.localCaches)

        cached(remote, 'a')
        cached(remote, 'b')

        // When:
        await publishClear({
          id: 'a',
          name,
          scope,
        })

        // Then:
        await vi.waitFor(() => expect([...remote.keys()]).toEqual(['b']))
      })

      it('should NOT reach it once its scope is disposed', async () => {
        // Given:
        const remote = cacheOf({ name }, other.localCaches)

        cached(remote, 'k')
        await TsFoundation.dispose(scope)

        // When:
        await publishClear({
          id: undefined,
          name,
          scope,
        })

        // Then:
        expect(remote.has('k')).toBe(true)
      })

    })

    describe('when the sender holds a cache of the name', () => {

      it('should skip its own clear, its caches being cleared by forget already', async () => {
        // Given:
        const remote = cacheOf({ name }, other.localCaches)
        const local = cacheOf({ name })

        cached(remote, 'k')
        cached(local, 'k')

        // When:
        await publishClear({
          id: undefined,
          name,
          scope,
        })

        // Then:
        await vi.waitFor(() => expect(remote.size).toBe(0))
        expect(local.has('k')).toBe(true)
      })

    })

    describe('when a message on the channel is not a clear', () => {

      it('should ignore it', async () => {
        // Given:
        const remote = cacheOf({ name }, other.localCaches)

        cached(remote, 'k')

        // When:
        await bus.publish({
          channel: `ts-foundation.cache.forget.${ scope.name }`,
          message: JSON.stringify({ name }),
        })

        // Then:
        expect(remote.has('k')).toBe(true)
      })

    })

    describe('when the scope has no bus store', () => {

      it('should resolve without publishing', async () => {
        // Given:
        const publish = vi.spyOn(bus, 'publish')

        scope.setStore({ bus: undefined })

        // When:
        await publishClear({
          id: undefined,
          name,
          scope,
        })

        // Then:
        expect(publish).not.toHaveBeenCalled()
      })

    })

    describe('when the bus fails to publish', () => {

      it('should reject with StoreFailure, the bus error as its cause', async () => {
        // Given:
        const error = new Error(faker.lorem.word())

        vi.spyOn(bus, 'publish').mockRejectedValue(error)

        // When:
        const call = publishClear({
          id: undefined,
          name,
          scope,
        })

        // Then:
        await expect(call).rejects.toBeInstanceOf(StoreFailure)
        await expect(call).rejects.toMatchObject({ cause: error })
      })

    })

    describe('when the bus fails to subscribe', () => {

      let log: Mock

      beforeEach(() => {
        log = vi.fn()
        scope.setLogger({ logger: { log } })
      })

      it('should report a StoreFailure to the scope\'s logger', async () => {
        // Given:
        const failing: BusStore = {
          publish: async () => undefined,
          subscribe: async () => Promise.reject(new Error(faker.lorem.word())),
        }

        scope.setStore({ bus: failing })

        // When:
        cacheOf({ name })

        // Then:
        await vi.waitFor(() => expect(log).toHaveBeenCalledWith(expect.objectContaining({
          level: 'error',
          name: StoreFailure.name,
          sender: 'Method.forget',
        })))
      })

    })

  })

})
