import { describe, expectTypeOf, it } from 'vitest'

import { Method } from '..'
import { MemoryCacheStore } from '../../stores'

describe('Method.HashTable', () => {

  it('should keep the type of sync and async methods', () => {
    class Target {

      @Method.HashTable()
      find (id: string): { id: string } {
        return { id }
      }

      @Method.HashTable({ ttl_ms: 1_000 })
      async load (id: string): Promise<string> {
        return id
      }

    }

    expectTypeOf(new Target().find('a')).toEqualTypeOf<{ id: string }>()
    expectTypeOf(new Target().load('a')).toEqualTypeOf<Promise<string>>()
  })

  it('should NOT take mode', () => {
    // @ts-expect-error the mode is detected at runtime
    Method.HashTable({ mode: 'sync' })

    expectTypeOf(Method.HashTable).toBeCallableWith()
  })

  describe('when shared is set', () => {

    it('should keep the type of an async method', () => {
      class Target {

        @Method.HashTable({
          shared: 'target.load',
          store: new MemoryCacheStore(),
          ttl_ms: 1_000,
        })
        async load (id: string): Promise<string> {
          return id
        }

      }

      expectTypeOf(new Target().load('a')).toEqualTypeOf<Promise<string>>()
    })

    it('should reject a sync method', () => {
      class Target {

        // @ts-expect-error a shared result is read from the store, so the method must be async
        @Method.HashTable({
          shared: 'target.find',
          ttl_ms: 1_000,
        })
        find (id: string): string {
          return id
        }

      }

      expectTypeOf(new Target().find).toBeFunction()
    })

    it('should require ttl_ms', () => {
      // @ts-expect-error a shared result needs an expiry
      Method.HashTable({ shared: 'target.load' })

      expectTypeOf(Method.HashTable).toBeCallableWith({
        shared: 'target.load',
        ttl_ms: 1_000,
      })
    })

    it('should NOT take store without shared', () => {
      // @ts-expect-error store is only for shared mode
      Method.HashTable({
        store: new MemoryCacheStore(),
        ttl_ms: 1_000,
      })

      expectTypeOf(Method.HashTable).toBeCallableWith({ ttl_ms: 1_000 })
    })

  })

})
