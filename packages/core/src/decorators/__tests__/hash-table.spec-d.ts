import { describe, expectTypeOf, it } from 'vitest'

import { Method } from '..'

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

  describe('when name is set', () => {

    it('should take it with or without by', () => {
      expectTypeOf(Method.HashTable).toBeCallableWith({
        name: 'target.find',
        ttl_ms: 1_000,
      })
      expectTypeOf(Method.HashTable<[string]>).toBeCallableWith({
        by: (key: string) => key,
        name: 'target.find',
      })
    })

    it('should NOT take it with shared', () => {
      Method.HashTable({
        // @ts-expect-error a shared cache is forgotten by shared
        name: 'target.find',
        shared: 'target.find',
        ttl_ms: 1_000,
      })

      expectTypeOf(Method.HashTable).toBeCallableWith()
    })

  })

  describe('when shared is set', () => {

    it('should keep the type of an async method', () => {
      class Target {

        @Method.HashTable({
          shared: 'target.load',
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

    it('should reject a sync method with its args in a variable', () => {
      const args = {
        shared: 'target.find',
        ttl_ms: 1_000,
      }

      class Target {

        // @ts-expect-error args holding shared resolve to the shared overload, which needs an async method
        @Method.HashTable(args)
        find (): string {
          return ''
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

  })

  describe('with by', () => {

    it('should keep the type of a sync or async method whose arguments by takes', () => {
      class Target {

        @Method.HashTable({ by: (id: string) => id })
        find (id: string, page: number): string {
          return `${ id }:${ page }`
        }

        @Method.HashTable({
          by: (id: string) => id,
          shared: 'target.load',
          ttl_ms: 1_000,
        })
        async load (id: string): Promise<string> {
          return id
        }

      }

      expectTypeOf(new Target().find('', 1)).toEqualTypeOf<string>()
      expectTypeOf(new Target().load('')).toEqualTypeOf<Promise<string>>()
    })

    it('should reject a method whose arguments by cannot take', () => {
      class Target {

        // @ts-expect-error by must take the arguments of the method
        @Method.HashTable({ by: (id: string) => id })
        find (page: number): number {
          return page
        }

        // @ts-expect-error by must take the arguments of the method
        @Method.HashTable({
          by: (id: string) => id,
          shared: 'target.load',
          ttl_ms: 1_000,
        })
        async load (page: number): Promise<number> {
          return page
        }

      }

      expectTypeOf(Target).toBeConstructibleWith()
    })

  })

})
