import { describe, expectTypeOf, it } from 'vitest'

import { Method } from '..'
import { MemoryCacheStore } from '../../stores'

describe('Method.Instance', () => {

  it('should keep the type of sync and async methods', () => {
    class Target {

      @Method.Instance()
      client (): { ok: boolean } {
        return { ok: true }
      }

      @Method.Instance({ ttl_ms: 1_000 })
      async token (): Promise<string> {
        return ''
      }

    }

    expectTypeOf(new Target().client()).toEqualTypeOf<{ ok: boolean }>()
    expectTypeOf(new Target().token()).toEqualTypeOf<Promise<string>>()
  })

  it('should NOT take mode', () => {
    // @ts-expect-error the mode is detected at runtime
    Method.Instance({ mode: 'sync' })

    expectTypeOf(Method.Instance).toBeCallableWith()
  })

  describe('when shared is set', () => {

    it('should keep the type of an async method', () => {
      class Target {

        @Method.Instance({
          shared: 'target.token',
          store: new MemoryCacheStore(),
          ttl_ms: 1_000,
        })
        async token (): Promise<string> {
          return ''
        }

      }

      expectTypeOf(new Target().token()).toEqualTypeOf<Promise<string>>()
    })

    it('should reject a sync method', () => {
      class Target {

        // @ts-expect-error a shared result is read from the store, so the method must be async
        @Method.Instance({
          shared: 'target.client',
          ttl_ms: 1_000,
        })
        client (): string {
          return ''
        }

      }

      expectTypeOf(new Target().client).toBeFunction()
    })

    it('should require ttl_ms', () => {
      // @ts-expect-error a shared result needs an expiry
      Method.Instance({ shared: 'target.token' })

      expectTypeOf(Method.Instance).toBeCallableWith({
        shared: 'target.token',
        ttl_ms: 1_000,
      })
    })

    it('should NOT take store without shared', () => {
      // @ts-expect-error store is only for shared mode
      Method.Instance({
        store: new MemoryCacheStore(),
        ttl_ms: 1_000,
      })

      expectTypeOf(Method.Instance).toBeCallableWith({ ttl_ms: 1_000 })
    })

  })

})
