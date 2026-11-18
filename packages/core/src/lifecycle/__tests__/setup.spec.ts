import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { Logger, TsFoundation } from '..'
import {
  MemoryBusStore,
  MemoryCacheStore,
  MemoryLockStore,
  MemoryQueueStore,
  MemoryRateStore,
} from '../../stores'
import { LOGGER, loggerOf } from '../lib/logger-registry'
import { storeOf, STORES } from '../lib/stores-registry'

describe(TsFoundation.name, () => {

  let bus: MemoryBusStore
  let cache: MemoryCacheStore
  let lock: MemoryLockStore
  let logger: Logger
  let queue: MemoryQueueStore
  let rate: MemoryRateStore

  beforeEach(() => {
    logger = { log: vi.fn() }
    bus = new MemoryBusStore()
    cache = new MemoryCacheStore()
    lock = new MemoryLockStore()
    queue = new MemoryQueueStore()
    rate = new MemoryRateStore()
  })

  afterEach(() => {
    TsFoundation.setup({
      logger: undefined,
      stores: {
        bus: undefined,
        cache: undefined,
        lock: undefined,
        queue: undefined,
        rate: undefined,
      },
    })
  })

  describe('setup', () => {

    describe('when stores are given', () => {

      it('should register them', () => {
        // When:
        TsFoundation.setup({
          stores: {
            bus,
            cache,
            lock,
            queue,
            rate,
          },
        })

        // Then:
        expect(storeOf('bus')).toBe(bus)
        expect(storeOf('cache')).toBe(cache)
        expect(storeOf('lock')).toBe(lock)
        expect(storeOf('queue')).toBe(queue)
        expect(storeOf('rate')).toBe(rate)
      })

    })

    describe('when called again', () => {

      it('should replace only the stores it names', () => {
        // Given:
        const replacement = new MemoryCacheStore()

        TsFoundation.setup({
          stores: {
            cache,
            lock,
          },
        })

        // When:
        TsFoundation.setup({ stores: { cache: replacement } })

        // Then:
        expect(storeOf('cache')).toBe(replacement)
        expect(storeOf('lock')).toBe(lock)
      })

      it('should remove a store named as undefined', () => {
        // Given:
        TsFoundation.setup({ stores: { cache } })

        // When:
        TsFoundation.setup({ stores: { cache: undefined } })

        // Then:
        expect(storeOf('cache')).toBeUndefined()
      })

      it('should keep the stores when stores is not given', () => {
        // Given:
        TsFoundation.setup({ stores: { rate } })

        // When:
        TsFoundation.setup({})

        // Then:
        expect(storeOf('rate')).toBe(rate)
      })

    })

    describe('when nothing is registered', () => {

      it('should have no store', () => {
        expect(storeOf('lock')).toBeUndefined()
      })

    })

    describe('when another copy of the package reads the stores', () => {

      it('should find them on globalThis under the shared symbol', () => {
        // When:
        TsFoundation.setup({ stores: { cache } })

        // Then:
        expect(STORES).toBe(Symbol.for('@ts-foundation/core/stores'))
        expect(Reflect.get(globalThis, STORES)).toEqual(expect.objectContaining({ cache }))
      })

    })

    describe('when a logger is given', () => {

      it('should register it', () => {
        // When:
        TsFoundation.setup({ logger })

        // Then:
        expect(loggerOf()).toBe(logger)
      })

      it('should replace the registered logger', () => {
        // Given:
        const replacement: Logger = { log: vi.fn() }

        TsFoundation.setup({ logger })

        // When:
        TsFoundation.setup({ logger: replacement })

        // Then:
        expect(loggerOf()).toBe(replacement)
      })

    })

    describe('when the logger is named as undefined', () => {

      it('should remove it', () => {
        // Given:
        TsFoundation.setup({ logger })

        // When:
        TsFoundation.setup({ logger: undefined })

        // Then:
        expect(loggerOf()).toBeUndefined()
      })

    })

    describe('when the logger is left out', () => {

      it('should keep the registered logger', () => {
        // Given:
        TsFoundation.setup({ logger })

        // When:
        TsFoundation.setup({ stores: { cache } })

        // Then:
        expect(loggerOf()).toBe(logger)
      })

    })

    describe('when no logger is registered', () => {

      it('should have no logger', () => {
        expect(loggerOf()).toBeUndefined()
      })

    })

    describe('when another copy of the package reads the logger', () => {

      it('should find it on globalThis under the shared symbol', () => {
        // When:
        TsFoundation.setup({ logger })

        // Then:
        expect(LOGGER).toBe(Symbol.for('@ts-foundation/core/logger'))
        expect(Reflect.get(globalThis, LOGGER)).toBe(logger)
      })

    })

  })

})
