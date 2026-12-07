import { describe, expectTypeOf, it } from 'vitest'

import { Fn, Method } from '..'

declare const context: ClassMethodDecoratorContext<unknown, () => number>
declare const read: (id: string) => number
declare const find: (id: string) => Promise<number>

describe('Method.Timeout', () => {

  it('should keep the type of an async method', () => {
    class Target {

      @Method.Timeout({ timeout_ms: 1 })
      async pull (): Promise<number> {
        return 1
      }

    }

    expectTypeOf(new Target().pull()).toEqualTypeOf<Promise<number>>()
  })

  it('should reject a sync method', () => {
    class Target {

      // @ts-expect-error a sync method
      @Method.Timeout({ timeout_ms: 1 })
      pull (): number {
        return 1
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should reject a sync method in the standard form', () => {
    const pull = (): number => 1

    // @ts-expect-error a sync method
    Method.Timeout({ timeout_ms: 1 })(pull, context)

    expectTypeOf(Method.Timeout).toBeCallableWith({ timeout_ms: 1 })
  })

  it('should require timeout_ms', () => {
    // @ts-expect-error timeout_ms is required
    Method.Timeout()

    // @ts-expect-error timeout_ms is required
    Fn.Timeout({})
  })

  it('should take only an async function in the function form', () => {
    expectTypeOf(Fn.Timeout({ timeout_ms: 1 })(find)).toEqualTypeOf<(id: string) => Promise<number>>()

    // @ts-expect-error Timeout takes an async function
    Fn.Timeout({ timeout_ms: 1 })(read)
  })

})
