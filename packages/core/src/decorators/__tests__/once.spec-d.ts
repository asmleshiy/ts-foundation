import { describe, expectTypeOf, it } from 'vitest'

import { Method } from '..'
import { MemoryCacheStore, MemoryLockStore } from '../../stores'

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

  describe('when shared is set', () => {

    it('should accept an async method returning Promise<void>, with optional stores and ttls', () => {
      class Target {

        @Method.Once({ shared: 'target.init' })
        async init (): Promise<void> {}

        @Method.Once({
          done_ttl_ms: 86_400_000,
          shared: 'target.register',
          stores: {
            cache: new MemoryCacheStore(),
            lock: new MemoryLockStore(),
          },
          ttl_ms: 60_000,
        })
        async register (): Promise<void> {}

      }

      expectTypeOf(new Target().register()).toEqualTypeOf<Promise<void>>()
    })

    it('should reject a sync method', () => {
      class Target {

        // @ts-expect-error the marker is read from the store, so the method must be async
        @Method.Once({ shared: 'target.start' })
        start (): void {}

      }

      expectTypeOf(Target).toBeConstructibleWith()
    })

    it('should reject a method with a result', () => {
      class Target {

        // @ts-expect-error later calls return undefined
        @Method.Once({ shared: 'target.token' })
        async token (): Promise<string> {
          return ''
        }

      }

      expectTypeOf(Target).toBeConstructibleWith()
    })

    it('should NOT take stores without shared', () => {
      // @ts-expect-error stores are only for shared mode
      Method.Once({ stores: { lock: new MemoryLockStore() } })

      expectTypeOf(Method.Once).toBeCallableWith({ shared: 'target.init' })
    })

  })

})
