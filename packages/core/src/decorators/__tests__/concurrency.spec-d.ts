import { describe, expectTypeOf, it } from 'vitest'

import { Fn, Method } from '..'

describe('Method.Concurrency', () => {

  it('should keep the type of an async method', () => {
    class Target {

      @Method.Concurrency({ limit: 2 })
      async pull (): Promise<number> {
        return 1
      }

      @Method.Concurrency({
        by: (account: string) => account,
        limit: 1,
      })
      async sync (account: string, page: number): Promise<number> {
        return account.length + page
      }

    }

    expectTypeOf(new Target().pull()).toEqualTypeOf<Promise<number>>()
    expectTypeOf(new Target().sync('', 1)).toEqualTypeOf<Promise<number>>()
  })

  it('should reject a sync method', () => {
    class Target {

      // @ts-expect-error a sync method
      @Method.Concurrency({ limit: 1 })
      pull (): number {
        return 1
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should reject a method whose arguments by cannot take', () => {
    class Target {

      // @ts-expect-error by must take the arguments of the method
      @Method.Concurrency({
        by: (account: string) => account,
        limit: 1,
      })
      async sync (page: number): Promise<number> {
        return page
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should require limit', () => {
    // @ts-expect-error limit is required
    Method.Concurrency({})

    expectTypeOf(Method.Concurrency).toBeCallableWith({ limit: 1 })
  })

  it('should keep the type of a function with Fn.Concurrency', () => {
    const sut = Fn.Concurrency({
      by: (account: string) => account,
      limit: 1,
    })(async (account: string): Promise<number> => account.length)

    expectTypeOf(sut).toEqualTypeOf<(account: string) => Promise<number>>()
  })

})
