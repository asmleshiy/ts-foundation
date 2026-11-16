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

})
