import { describe, expectTypeOf, it } from 'vitest'

import { Method } from '..'

declare const context: ClassMethodDecoratorContext<unknown, () => Promise<string>>

describe('Method.Once', () => {

  it('should accept methods returning void or Promise<void>', () => {
    class Target {

      @Method.Once()
      start (): void {}

      @Method.Once()
      async load (): Promise<void> {}

    }

    expectTypeOf(new Target().load()).toEqualTypeOf<Promise<void>>()
  })

  it('should reject a method with a result', () => {
    class Target {

      // @ts-expect-error later calls return undefined
      @Method.Once()
      count (): number {
        return 1
      }

      // @ts-expect-error later calls return undefined
      @Method.Once()
      async token (): Promise<string> {
        return ''
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should apply the same rule to the standard form', () => {
    const token = async (): Promise<string> => ''

    // @ts-expect-error later calls return undefined
    Method.Once()(token, context)

    expectTypeOf(Method.Once).toBeCallableWith()
  })

  it('should take no shared key', () => {
    class Target {

      // @ts-expect-error Once runs per instance, in one process
      @Method.Once({ shared: 'target.init' })
      async init (): Promise<void> {}

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

})
