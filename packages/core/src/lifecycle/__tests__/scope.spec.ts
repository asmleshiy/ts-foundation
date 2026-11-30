import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { Logger, TsFoundation, TsFoundationScope } from '..'
import { TypeFailure } from '../../exceptions'
import {
  MemoryBusStore,
  MemoryCacheStore,
  MemoryLockStore,
  MemoryQueueStore,
  MemoryRateStore,
} from '../../stores'
import {
  CACHE_SWEEP_MS,
  consoleLogger,
  GLOBAL_NAME,
  GLOBAL_SCOPE,
  globalScope,
  isScope,
  loggerOf,
  storeOf,
} from '../lib/scope'

describe(TsFoundationScope.name, () => {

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
    TsFoundation.reset()
  })

  describe('the global scope', () => {

    describe('when stores are set', () => {

      it('should hold them', () => {
        // When:
        TsFoundation.setStore({
          bus,
          cache,
          lock,
          queue,
          rate,
        })

        // Then:
        expect(storeOf('bus')).toBe(bus)
        expect(storeOf('cache')).toBe(cache)
        expect(storeOf('lock')).toBe(lock)
        expect(storeOf('queue')).toBe(queue)
        expect(storeOf('rate')).toBe(rate)
      })

      it('should replace only the stores named', () => {
        // Given:
        const replacement = new MemoryCacheStore()

        TsFoundation.setStore({
          cache,
          lock,
        })

        // When:
        TsFoundation.setStore({ cache: replacement })

        // Then:
        expect(storeOf('cache')).toBe(replacement)
        expect(storeOf('lock')).toBe(lock)
      })

      it('should remove a store named as undefined', () => {
        // Given:
        TsFoundation.setStore({ cache })

        // When:
        TsFoundation.setStore({ cache: undefined })

        // Then:
        expect(storeOf('cache')).toBeUndefined()
      })

      it('should keep the logger', () => {
        // Given:
        TsFoundation.setLogger({ logger })

        // When:
        TsFoundation.setStore({ cache })

        // Then:
        expect(loggerOf()).toBe(logger)
      })

    })

    describe('when a logger is set', () => {

      it('should hold it', () => {
        // When:
        TsFoundation.setLogger({ logger })

        // Then:
        expect(loggerOf()).toBe(logger)
      })

      it('should go back to the console logger when set as undefined', () => {
        // Given:
        TsFoundation.setLogger({ logger })

        // When:
        TsFoundation.setLogger({ logger: undefined })

        // Then:
        expect(loggerOf()).toBe(consoleLogger)
      })

      it('should report nothing when set as null', () => {
        // When:
        TsFoundation.setLogger({ logger: null })

        // Then:
        expect(loggerOf()).toBeUndefined()
      })

      it('should keep the stores', () => {
        // Given:
        TsFoundation.setStore({ rate })

        // When:
        TsFoundation.setLogger({ logger })

        // Then:
        expect(storeOf('rate')).toBe(rate)
      })

    })

    describe('when calls are chained', () => {

      it('should configure the global scope with each', () => {
        // When:
        const sut = TsFoundation
          .setLogger({ logger })
          .setStore({ cache })

        // Then:
        expect(sut).toBe(globalScope())
        expect(loggerOf()).toBe(logger)
        expect(storeOf('cache')).toBe(cache)
      })

    })

    describe('when reset', () => {

      it('should remove its logger and stores', () => {
        // Given:
        TsFoundation
          .setLogger({ logger })
          .setStore({
            bus,
            cache,
          })

        // When:
        TsFoundation.reset()

        // Then:
        expect(loggerOf()).toBe(consoleLogger)
        expect(storeOf('bus')).toBeUndefined()
        expect(storeOf('cache')).toBeUndefined()
      })

    })

    describe('when nothing is set', () => {

      it('should have the console logger and no store', () => {
        expect(loggerOf()).toBe(consoleLogger)
        expect(storeOf('lock')).toBeUndefined()
      })

      it('should be named global', () => {
        expect(globalScope().name).toBe(GLOBAL_NAME)
      })

    })

    describe('when another copy of the package reads it', () => {

      it('should find it on globalThis under the shared symbol', () => {
        // When:
        TsFoundation.setStore({ cache })

        // Then:
        expect(GLOBAL_SCOPE).toBe(Symbol.for('@ts-foundation/core/scope'))
        expect(Reflect.get(globalThis, GLOBAL_SCOPE)).toBe(globalScope())
      })

    })

  })

  describe('a new scope', () => {

    let sut: TsFoundationScope

    beforeEach(() => {
      sut = TsFoundation.newScope({ name: faker.string.alpha(8) })
    })

    describe('when it has its own logger and stores', () => {

      it('should use them over the global ones', () => {
        // Given:
        TsFoundation
          .setLogger({ logger: { log: vi.fn() } })
          .setStore({ cache: new MemoryCacheStore() })

        // When:
        sut
          .setLogger({ logger })
          .setStore({ cache })

        // Then:
        expect(loggerOf(sut)).toBe(logger)
        expect(storeOf('cache', sut)).toBe(cache)
      })

      it('should leave the global scope unchanged', () => {
        // When:
        sut
          .setLogger({ logger })
          .setStore({ cache })

        // Then:
        expect(loggerOf()).toBe(consoleLogger)
        expect(storeOf('cache')).toBeUndefined()
      })

    })

    describe('when it has no logger or store of a kind', () => {

      it('should use the global scope\'s', () => {
        // Given:
        sut.setStore({ cache })

        // When:
        TsFoundation
          .setLogger({ logger })
          .setStore({ lock })

        // Then:
        expect(loggerOf(sut)).toBe(logger)
        expect(storeOf('lock', sut)).toBe(lock)
        expect(storeOf('cache', sut)).toBe(cache)
      })

    })

    describe('when its logger is null', () => {

      it('should report nothing while the global scope has a logger', () => {
        // Given:
        TsFoundation.setLogger({ logger })

        // When:
        sut.setLogger({ logger: null })

        // Then:
        expect(loggerOf(sut)).toBeUndefined()
      })

    })

    describe('when the global logger is null', () => {

      it('should report nothing without a logger of its own', () => {
        // When:
        TsFoundation.setLogger({ logger: null })

        // Then:
        expect(loggerOf(sut)).toBeUndefined()
      })

    })

    describe('when nothing is set', () => {

      it('should use the console logger', () => {
        expect(loggerOf(sut)).toBe(consoleLogger)
      })

    })

    describe('when named', () => {

      it('should keep its name', () => {
        // Given:
        const name = faker.string.alpha(8)

        // When:
        const scope = TsFoundation.newScope({ name })

        // Then:
        expect(scope.name).toBe(name)
      })

      it.each(['', undefined, 42])('should throw TypeFailure for the name %j', name => {
        // @ts-expect-error a name is a non-empty string
        expect(() => TsFoundation.newScope({ name })).toThrow(TypeFailure)
      })

    })

    describe('when reset', () => {

      it('should use the global scope\'s again', () => {
        // Given:
        TsFoundation.setStore({ cache })
        sut.setStore({ cache: new MemoryCacheStore() })

        // When:
        sut.reset()

        // Then:
        expect(storeOf('cache', sut)).toBe(cache)
      })

    })

    describe('when a cache sweep period is set', () => {

      it('should use the global scope\'s without one of its own, 60 seconds by default', () => {
        expect(sut.cache_sweep_ms).toBe(CACHE_SWEEP_MS)

        TsFoundation.setCacheSweep({ every_ms: 5_000 })

        expect(sut.cache_sweep_ms).toBe(5_000)
      })

      it('should use its own over the global one, until set as undefined or reset', () => {
        // Given:
        TsFoundation.setCacheSweep({ every_ms: 5_000 })

        // When:
        sut.setCacheSweep({ every_ms: 1_000 })

        // Then:
        expect(sut.cache_sweep_ms).toBe(1_000)
        expect(sut.setCacheSweep({ every_ms: undefined }).cache_sweep_ms).toBe(5_000)
        expect(sut.setCacheSweep({ every_ms: 1_000 }).reset().cache_sweep_ms).toBe(5_000)
      })

      it('should go back to 60 seconds once the global scope is reset', () => {
        // Given:
        TsFoundation.setCacheSweep({ every_ms: 5_000 })

        // When:
        TsFoundation.reset()

        // Then:
        expect(globalScope().cache_sweep_ms).toBe(CACHE_SWEEP_MS)
      })

      it.each<[string, unknown]>([
        ['zero', 0],
        ['a negative number', -1],
        ['Infinity', Infinity],
        ['NaN', Number.NaN],
        ['a string', '1000'],
      ])('should throw TypeFailure for %s', (_case, every_ms) => {
        expect(() => Reflect.apply(sut.setCacheSweep, sut, [{ every_ms }])).toThrow(TypeFailure)
      })

    })

    describe('when told apart from other values', () => {

      it('should be a scope', () => {
        expect(isScope(sut)).toBe(true)
        expect(isScope(globalScope())).toBe(true)
      })

      it.each([undefined, null, {}, TsFoundation])('should NOT take %s for a scope', value => {
        expect(isScope(value)).toBe(false)
      })

    })

  })

  describe('the console logger', () => {

    it.each(['debug', 'error', 'info', 'warn'] as const)('should write a %s record to its console method', level => {
      // Given:
      const write = vi.spyOn(console, level).mockImplementation(() => undefined)
      const message = faker.lorem.sentence()

      // When:
      consoleLogger.log({
        code: '1.0',
        level,
        message,
        method: 'fetch',
        name: 'FailureInstance',
        scope: GLOBAL_NAME,
        sender: 'Api',
      })

      // Then:
      expect(write).toHaveBeenCalledExactlyOnceWith(`Api.fetch FailureInstance: ${ message }`, {
        code: '1.0',
        scope: GLOBAL_NAME,
      })
      write.mockRestore()
    })

  })

})
