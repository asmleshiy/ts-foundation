import { describe, expectTypeOf, it } from 'vitest'

import {
  flipSchema,
  merge,
  projection,
  switchSchema,
} from '../..'

describe('projection result types', () => {

  it('should type switchSchema output by the schema values', () => {
    expectTypeOf(switchSchema({ userId: 'x' }, { userId: 'user_id' } as const)).toEqualTypeOf<{ user_id: string }>()
  })

  it('should type flipSchema output as readonly swapped keys', () => {
    expectTypeOf(flipSchema({ userId: 'user_id' } as const)).toEqualTypeOf<{ readonly user_id: 'userId' }>()
  })

  it('should type merge output with the second object winning', () => {
    expectTypeOf(merge({ a: 1, shared: 1 }, { shared: 'x' })).toEqualTypeOf<{ a: number, shared: string }>()
  })

  it('should drop function fields from projection output', () => {
    expectTypeOf(projection({ id: 1, fn: () => {} })).toEqualTypeOf<{ id: number }>()
  })

})
