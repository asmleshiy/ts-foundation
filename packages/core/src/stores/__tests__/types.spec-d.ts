import { describe, expectTypeOf, it } from 'vitest'

import {
  BusStore,
  BusSubscribeArgs,
  BusUnsubscribe,
  CacheEntry,
  CacheSetArgs,
  CacheStore,
  LockAcquireArgs,
  LockStore,
  QueueClaimArgs,
  QueueEntry,
  QueueStore,
  RateStore,
  RateTakeArgs,
  RateTakeResult,
  StoreKey,
} from '..'

describe('stores', () => {

  it('should take one args object per method', () => {
    expectTypeOf<CacheStore['set']>().parameters.toEqualTypeOf<[CacheSetArgs]>()
    expectTypeOf<LockStore['acquire']>().parameters.toEqualTypeOf<[LockAcquireArgs]>()
    expectTypeOf<RateStore['take']>().parameters.toEqualTypeOf<[RateTakeArgs]>()
    expectTypeOf<QueueStore['claim']>().parameters.toEqualTypeOf<[QueueClaimArgs]>()
    expectTypeOf<BusStore['subscribe']>().parameters.toEqualTypeOf<[BusSubscribeArgs]>()
  })

  it('should return promises', () => {
    expectTypeOf<CacheStore['get']>().returns.toEqualTypeOf<Promise<CacheEntry>>()
    expectTypeOf<CacheStore['set']>().returns.toEqualTypeOf<Promise<boolean>>()
    expectTypeOf<LockStore['extend']>().returns.toEqualTypeOf<Promise<boolean>>()
    expectTypeOf<RateStore['take']>().returns.toEqualTypeOf<Promise<RateTakeResult>>()
    expectTypeOf<QueueStore['claim']>().returns.toEqualTypeOf<Promise<QueueEntry[]>>()
    expectTypeOf<BusStore['subscribe']>().returns.toEqualTypeOf<Promise<BusUnsubscribe>>()
  })

  it('should key by a name and an optional id', () => {
    expectTypeOf<StoreKey>().toEqualTypeOf<{ id?: string, name: string }>()
  })

  it('should let a class implement a store', () => {
    class Cache implements CacheStore {

      delete = async (): Promise<void> => undefined

      get = async (): Promise<CacheEntry> => ({ generation: '0' })

      set = async (): Promise<boolean> => true

    }

    expectTypeOf(new Cache()).toExtend<CacheStore>()
  })

})
