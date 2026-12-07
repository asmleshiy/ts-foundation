import { describe, expectTypeOf, it } from 'vitest'

import { Fn, Method } from '..'

type Handle = (kind: string) => Promise<string | undefined>

declare const context: ClassMethodDecoratorContext<unknown, () => Promise<number>>
declare const handle: Handle
declare const count: (kind: string) => Promise<number>
declare const read: (kind: string) => string | undefined

const isPaid = (kind: string): boolean => kind === 'paid'

describe('Method.Filter', () => {

  it('should accept async methods that can resolve to undefined', () => {
    class Target {

      @Method.Filter({ if: isPaid })
      async run (kind: string): Promise<void> {
        await Promise.resolve(kind)
      }

      @Method.Filter({ if: isPaid })
      async pull (kind: string, page: number): Promise<string | undefined> {
        return `${ kind }:${ page }`
      }

    }

    expectTypeOf(new Target().pull('paid', 1)).toEqualTypeOf<Promise<string | undefined>>()
  })

  it('should reject a method whose result cannot be undefined', () => {
    class Target {

      // @ts-expect-error a filtered call resolves to undefined
      @Method.Filter({ if: isPaid })
      async pull (kind: string): Promise<string> {
        return kind
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should reject an if that cannot take the arguments of the method', () => {
    class Target {

      // @ts-expect-error if must take the arguments of the method
      @Method.Filter({ if: isPaid })
      async pull (page: number): Promise<number | undefined> {
        return page
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should reject a sync method', () => {
    class Target {

      // @ts-expect-error a sync method
      @Method.Filter({ if: isPaid })
      pull (kind: string): string | undefined {
        return kind
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should apply the same rules to the standard form', () => {
    const pull = async (): Promise<number> => 1

    // @ts-expect-error a filtered call resolves to undefined
    Method.Filter({ if: () => true })(pull, context)

    expectTypeOf(Method.Filter).toBeCallableWith({ if: () => true })
  })

})

describe('Fn.Filter', () => {

  it('should return a wrapper of the function type', () => {
    expectTypeOf(Fn.Filter({ if: isPaid })(handle)).toEqualTypeOf<Handle>()
  })

  it('should reject a function whose result cannot be undefined, or a sync one', () => {
    // @ts-expect-error a filtered call resolves to undefined
    Fn.Filter({ if: isPaid })(count)

    // @ts-expect-error a sync function
    Fn.Filter({ if: isPaid })(read)

    expectTypeOf(Fn.Filter).toBeCallableWith({ if: () => true })
  })

})
