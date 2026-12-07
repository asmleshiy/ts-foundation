import { describe, expectTypeOf, it } from 'vitest'

import {
  TsFoundation,
  TsFoundationLoggerArgs,
  TsFoundationScope,
  TsFoundationStores,
} from '..'

describe(TsFoundation.name, () => {

  it('should take one args object per builder call', () => {
    expectTypeOf(TsFoundation.setLogger).parameters.toEqualTypeOf<[TsFoundationLoggerArgs]>()
    expectTypeOf(TsFoundation.setStore).parameters.toEqualTypeOf<[TsFoundationStores]>()
  })

  it('should return the scope for the next call', () => {
    expectTypeOf(TsFoundation.setLogger).returns.toEqualTypeOf<TsFoundationScope>()
    expectTypeOf(TsFoundation.setStore).returns.toEqualTypeOf<TsFoundationScope>()
    expectTypeOf(TsFoundation.reset).returns.toEqualTypeOf<TsFoundationScope>()
    expectTypeOf(TsFoundation.newScope).returns.toEqualTypeOf<TsFoundationScope>()
  })

  it('should reject an object that is not a store', () => {
    // @ts-expect-error a cache store needs get, set and delete
    TsFoundation.setStore({ cache: { get: async () => undefined } })

    expectTypeOf(TsFoundation.newScope({ name: 'billing' }).setStore).toBeFunction()
  })

  it('should reject a logger without log', () => {
    // @ts-expect-error a logger needs log
    TsFoundation.setLogger({ logger: { error: () => undefined } })

    expectTypeOf(TsFoundation.newScope({ name: 'billing' }).setLogger).toBeFunction()
  })

  it('should require the logger, undefined included', () => {
    // @ts-expect-error logger is required
    TsFoundation.setLogger({})

    expectTypeOf<undefined>().toExtend<TsFoundationLoggerArgs['logger']>()
  })

})
