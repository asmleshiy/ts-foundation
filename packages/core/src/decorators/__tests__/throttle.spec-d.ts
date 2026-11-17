import { describe, expectTypeOf, it } from 'vitest'

import { Method } from '..'

describe('Method.Throttle', () => {

  it('should keep the type of an async method', () => {
    class Target {

      @Method.Throttle({
        limit: 10,
        per_ms: 1_000,
      })
      async pull (): Promise<number> {
        return 1
      }

    }

    expectTypeOf(new Target().pull()).toEqualTypeOf<Promise<number>>()
  })

  it('should reject a sync method', () => {
    class Target {

      // @ts-expect-error a sync method
      @Method.Throttle({ limit: 10 })
      pull (): number {
        return 1
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should keep the type of an async method with shared', () => {
    class Target {

      @Method.Throttle({
        limit: 10,
        shared: 'target.pull',
      })
      async pull (): Promise<number> {
        return 1
      }

    }

    expectTypeOf(new Target().pull()).toEqualTypeOf<Promise<number>>()
  })

  it('should reject a sync method with shared', () => {
    class Target {

      // @ts-expect-error a sync method
      @Method.Throttle({ shared: 'target.pull' })
      pull (): number {
        return 1
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

})
