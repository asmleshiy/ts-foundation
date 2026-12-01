import { describe, expectTypeOf, it } from 'vitest'

import {
  isFiniteNumber,
  isObject,
  isPlainObject,
  isValidDate,
} from '..'

describe('type predicates', () => {

  it('should take unknown', () => {
    expectTypeOf(isObject).parameter(0).toEqualTypeOf<unknown>()
    expectTypeOf(isPlainObject).parameter(0).toEqualTypeOf<unknown>()
    expectTypeOf(isFiniteNumber).parameter(0).toEqualTypeOf<unknown>()
    expectTypeOf(isValidDate).parameter(0).toEqualTypeOf<unknown>()
  })

  it('should narrow to what each checks', () => {
    expectTypeOf(isObject).guards.toEqualTypeOf<object>()
    expectTypeOf(isPlainObject).guards.toEqualTypeOf<Record<string, unknown>>()
    expectTypeOf(isFiniteNumber).guards.toEqualTypeOf<number>()
    expectTypeOf(isValidDate).guards.toEqualTypeOf<Date>()
  })

})
