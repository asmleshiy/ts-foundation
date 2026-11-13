import { describe, expectTypeOf, it } from 'vitest'

import { Value } from '..'

declare const maybe: string | null | undefined
declare const items: readonly (number | undefined)[]
declare const mutable: number[]
declare const maybeArray: readonly number[] | undefined

describe(Value.name, () => {

  it('should drop null and undefined after a nil check', () => {
    expectTypeOf(Value.orThrowNilResult(maybe)).toEqualTypeOf<string>()
    expectTypeOf(Value.notNilOrThrowCanceled(maybe)).toEqualTypeOf<string>()
    expectTypeOf(Value.firstOrThrowEmptyArray(items)).toEqualTypeOf<number>()
    expectTypeOf(Value.lastOrThrowEmptyArray(items)).toEqualTypeOf<number>()
  })

  it('should keep the array type, readonly included', () => {
    expectTypeOf(Value.orThrowEmptyArray(items)).toEqualTypeOf<readonly (number | undefined)[]>()
    expectTypeOf(Value.orThrowEmptyArray(mutable)).toEqualTypeOf<number[]>()
  })

  it('should accept a missing array and return the array type', () => {
    expectTypeOf(Value.arrayNotEmptyOrThrowCanceled(maybeArray)).toEqualTypeOf<readonly number[]>()
  })

  it('should return literal booleans', () => {
    expectTypeOf(Value.trueOrThrowCondition(1)).toEqualTypeOf<true>()
    expectTypeOf(Value.trueOrThrowCanceled(1)).toEqualTypeOf<true>()
    expectTypeOf(Value.falseOrThrowCondition(0)).toEqualTypeOf<false>()
    expectTypeOf(Value.falseOrThrowCanceled(0)).toEqualTypeOf<false>()
  })

})
