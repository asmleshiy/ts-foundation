import { describe, expectTypeOf, it } from 'vitest'

import { Method } from '..'
import { MemoryLockStore } from '../../stores'

declare const context: ClassMethodDecoratorContext<unknown, () => Promise<number>>

describe('Method.Single', () => {

  it('should accept async methods that can resolve to undefined', () => {
    class Target {

      @Method.Single()
      async run (): Promise<void> {}

      @Method.Single()
      async pull (): Promise<number | undefined> {
        return 1
      }

    }

    expectTypeOf(new Target().pull()).toEqualTypeOf<Promise<number | undefined>>()
  })

  it('should accept any async method with error: true', () => {
    class Target {

      @Method.Single({ error: true })
      async pull (): Promise<number> {
        return 1
      }

    }

    expectTypeOf(new Target().pull()).toEqualTypeOf<Promise<number>>()
  })

  it('should reject a method whose result cannot be undefined without error: true', () => {
    class Target {

      // @ts-expect-error a skipped call resolves to undefined
      @Method.Single()
      async pull (): Promise<number> {
        return 1
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should reject a sync method', () => {
    class Target {

      // @ts-expect-error a sync method
      @Method.Single({ error: true })
      pull (): number {
        return 1
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should apply the same rules to the standard form', () => {
    const pull = async (): Promise<number> => 1

    // @ts-expect-error a skipped call resolves to undefined
    Method.Single()(pull, context)

    expectTypeOf(Method.Single({ error: true })(pull, context)).toEqualTypeOf<() => Promise<number>>()
  })

  describe('when shared is set', () => {

    it('should accept the shared args with an optional store and ttl_ms', () => {
      class Target {

        @Method.Single({ shared: 'target.run' })
        async run (): Promise<void> {}

        @Method.Single({
          error: true,
          shared: 'target.pull',
          store: new MemoryLockStore(),
          ttl_ms: 60_000,
        })
        async pull (): Promise<number> {
          return 1
        }

      }

      expectTypeOf(new Target().pull()).toEqualTypeOf<Promise<number>>()
    })

    it('should reject a method whose result cannot be undefined without error: true', () => {
      class Target {

        // @ts-expect-error a skipped call resolves to undefined
        @Method.Single({ shared: 'target.pull' })
        async pull (): Promise<number> {
          return 1
        }

      }

      expectTypeOf(Target).toBeConstructibleWith()
    })

    it('should reject a sync method', () => {
      class Target {

        // @ts-expect-error a sync method
        @Method.Single({
          error: true,
          shared: 'target.pull',
        })
        pull (): number {
          return 1
        }

      }

      expectTypeOf(Target).toBeConstructibleWith()
    })

    it('should NOT take store without shared', () => {
      // @ts-expect-error store is only for shared mode
      Method.Single({ store: new MemoryLockStore() })

      expectTypeOf(Method.Single).toBeCallableWith({ shared: 'target.run' })
    })

  })

})
