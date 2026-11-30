import { describe, expectTypeOf, it } from 'vitest'

import { Method } from '..'

declare const context: ClassMethodDecoratorContext<unknown, () => number>

describe('Method.Delay', () => {

  it('should keep the type of an async method', () => {
    class Target {

      @Method.Delay({ delay_ms: 1 })
      async pull (): Promise<number> {
        return 1
      }

    }

    expectTypeOf(new Target().pull()).toEqualTypeOf<Promise<number>>()
  })

  it('should take max_delay_ms beside delay_ms', () => {
    expectTypeOf(Method.Delay).toBeCallableWith({
      delay_ms: 1,
      max_delay_ms: 2,
    })
  })

  it('should reject a sync method', () => {
    class Target {

      // @ts-expect-error a sync method
      @Method.Delay({ delay_ms: 1 })
      pull (): number {
        return 1
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should reject a sync method in the standard form', () => {
    const pull = (): number => 1

    // @ts-expect-error a sync method
    Method.Delay({ delay_ms: 1 })(pull, context)

    expectTypeOf(Method.Delay).toBeCallableWith()
  })

})
