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

})
