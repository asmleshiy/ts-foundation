import { describe, expectTypeOf, it } from 'vitest'

import { Method } from '..'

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

  describe('when name is set', () => {

    it('should take it alone or with ttl_ms', () => {
      expectTypeOf(Method.Instance).toBeCallableWith({ name: 'target.client' })
      expectTypeOf(Method.Instance).toBeCallableWith({
        name: 'target.token',
        ttl_ms: 1_000,
      })
    })

    it('should NOT take it with shared', () => {
      Method.Instance({
        // @ts-expect-error a shared cache is forgotten by shared
        name: 'target.token',
        shared: 'target.token',
        ttl_ms: 1_000,
      })

      expectTypeOf(Method.Instance).toBeCallableWith()
    })

  })

  describe('when shared is set', () => {

    it('should keep the type of an async method', () => {
      class Target {

        @Method.Instance({
          shared: 'target.token',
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

    it('should reject a sync method with its args in a variable', () => {
      const args = {
        shared: 'target.client',
        ttl_ms: 1_000,
      }

      class Target {

        // @ts-expect-error args holding shared resolve to the shared overload, which needs an async method
        @Method.Instance(args)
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

  })

})
