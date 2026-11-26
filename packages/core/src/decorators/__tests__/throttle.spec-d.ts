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

  describe('with by', () => {

    it('should keep the type of a method whose arguments by takes', () => {
      class Target {

        @Method.Throttle({ by: (ip: string) => ip })
        async pull (ip: string, page: number): Promise<number> {
          return page + ip.length
        }

        @Method.Throttle({
          by: (ip: string) => ip,
          shared: 'target.pull',
        })
        async pullShared (ip: string): Promise<number> {
          return ip.length
        }

      }

      expectTypeOf(new Target().pull('', 1)).toEqualTypeOf<Promise<number>>()
      expectTypeOf(new Target().pullShared('')).toEqualTypeOf<Promise<number>>()
    })

    it('should reject a method whose arguments by cannot take', () => {
      class Target {

        // @ts-expect-error by must take the arguments of the method
        @Method.Throttle({ by: (ip: string) => ip })
        async pull (page: number): Promise<number> {
          return page
        }

        // @ts-expect-error by must take the arguments of the method
        @Method.Throttle({
          by: (ip: string) => ip,
          shared: 'target.pull',
        })
        async pullShared (page: number): Promise<number> {
          return page
        }

      }

      expectTypeOf(Target).toBeConstructibleWith()
    })

    it('should reject a by that returns no string', () => {
      // @ts-expect-error by returns a string
      Method.Throttle({ by: (page: number) => page })
    })

    it('should reject concurrency', () => {
      // @ts-expect-error concurrency moved to Method.Concurrency
      Method.Throttle({ concurrency: 1 })
    })

  })

})
