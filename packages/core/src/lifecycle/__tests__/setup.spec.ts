import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import { TsFoundation } from '..'
import {
  MemoryCacheStore,
  MemoryLockStore,
  MemoryQueueStore,
  MemoryRateStore,
} from '../../stores'
import { storeOf, STORES } from '../lib/stores-registry'

describe(TsFoundation.name, () => {

  let cache: MemoryCacheStore
  let lock: MemoryLockStore
  let queue: MemoryQueueStore
  let rate: MemoryRateStore

  beforeEach(() => {
    cache = new MemoryCacheStore()
    lock = new MemoryLockStore()
    queue = new MemoryQueueStore()
    rate = new MemoryRateStore()
  })

  afterEach(() => {
    TsFoundation.setup({
      stores: {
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
            cache,
            lock,
            queue,
            rate,
          },
        })

        // Then:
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

  })

})
