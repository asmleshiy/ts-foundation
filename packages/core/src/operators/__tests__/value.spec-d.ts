import { describe, expectTypeOf, it } from 'vitest'

import { Value, ValueGuards } from '..'
import { NotFoundFailure } from '../../exceptions'

declare const maybe: string | null | undefined
declare const flag: boolean
declare const count: number
declare const items: readonly (number | undefined)[]
declare const mutable: number[]
declare const maybeArray: readonly number[] | undefined

describe(Value.name, () => {

  it('should drop null and undefined after a nil check', () => {
    expectTypeOf(Value.present(maybe)).toEqualTypeOf<string>()
  })

  it('should return the element as typed', () => {
    expectTypeOf(Value.first(items)).toEqualTypeOf<number | undefined>()
    expectTypeOf(Value.last(mutable)).toEqualTypeOf<number>()
  })

  it('should keep the array type, readonly included', () => {
    expectTypeOf(Value.nonEmpty(items)).toEqualTypeOf<readonly (number | undefined)[]>()
    expectTypeOf(Value.nonEmpty(mutable)).toEqualTypeOf<number[]>()
    expectTypeOf(Value.nonEmpty(maybeArray)).toEqualTypeOf<readonly number[]>()
  })

  it('should narrow truthy to the truthy part', () => {
    expectTypeOf(Value.truthy(flag)).toEqualTypeOf<true>()
    expectTypeOf(Value.truthy(maybe)).toEqualTypeOf<string>()
    expectTypeOf(Value.truthy(count)).toEqualTypeOf<number>()
  })

  it('should narrow falsy to the falsy part, keeping a wide number', () => {
    expectTypeOf(Value.falsy(flag)).toEqualTypeOf<false>()
    expectTypeOf(Value.falsy(maybe)).toEqualTypeOf<'' | null | undefined>()
    expectTypeOf(Value.falsy(count)).toEqualTypeOf<number>()
  })

  it('should give the same guard types from or and canceled', () => {
    expectTypeOf(Value.or(() => new NotFoundFailure())).toEqualTypeOf<ValueGuards>()
    expectTypeOf(Value.canceled).toEqualTypeOf<ValueGuards>()
    expectTypeOf(Value.or(() => new NotFoundFailure()).present(maybe)).toEqualTypeOf<string>()
  })

  it('should take an issue factory only', () => {
    // @ts-expect-error: an issue, not a factory
    Value.or(new NotFoundFailure())
  })

  it('should keep the guards point-free in a chain', () => {
    expectTypeOf(Promise.resolve(maybe).then(Value.present)).toEqualTypeOf<Promise<string>>()
    expectTypeOf(Promise.resolve(mutable).then(Value.canceled.nonEmpty)).toEqualTypeOf<Promise<number[]>>()
  })

})
