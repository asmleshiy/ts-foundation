import { describe, expectTypeOf, it } from 'vitest'

import { Method } from '..'
import { isFailure, NotFoundFailure } from '../../exceptions'

describe('Method.Retry', () => {

  it('should accept error classes in where and where_not', () => {
    expectTypeOf(Method.Retry).toBeCallableWith({ where: [NotFoundFailure, TypeError] })
    expectTypeOf(Method.Retry).toBeCallableWith({ where_not: [NotFoundFailure] })
  })

  it('should accept a predicate in if, not in where', () => {
    expectTypeOf(Method.Retry).toBeCallableWith({ if: isFailure })

    // @ts-expect-error where takes classes
    Method.Retry({ where: [isFailure] })
  })

  it('should reject more than one filter', () => {
    Method.Retry({
      where: [TypeError],
      // @ts-expect-error one filter at most
      where_not: [NotFoundFailure],
    })

    Method.Retry({
      where_not: [NotFoundFailure],
      // @ts-expect-error one filter at most
      if: isFailure,
    })

    expectTypeOf(Method.Retry).toBeCallableWith()
  })

  it('should reject a sync method', () => {
    class Target {

      // @ts-expect-error a sync method
      @Method.Retry({ count: 1 })
      pull (): number {
        return 1
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

})
