import { describe, expectTypeOf, it } from 'vitest'

import { TsFoundation, TsFoundationSetupArgs } from '..'

describe(TsFoundation.name, () => {

  it('should take one setup args object', () => {
    expectTypeOf(TsFoundation.setup).parameters.toEqualTypeOf<[TsFoundationSetupArgs]>()
  })

  it('should reject an object that is not a store', () => {
    // @ts-expect-error a cache store needs get, set and delete
    TsFoundation.setup({ stores: { cache: { get: async () => undefined } } })

    expectTypeOf(TsFoundation.setup).returns.toBeVoid()
  })

  it('should reject a logger without log', () => {
    // @ts-expect-error a logger needs log
    TsFoundation.setup({ logger: { error: () => undefined } })

    expectTypeOf(TsFoundation.setup).returns.toBeVoid()
  })

  it('should take undefined as the logger', () => {
    expectTypeOf<undefined>().toExtend<TsFoundationSetupArgs['logger']>()
  })

})
