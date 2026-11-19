import { describe, expectTypeOf, it } from 'vitest'

import { Fn, Method } from '..'

declare const poll: () => Promise<void>
declare const watch: (signal?: AbortSignal) => Promise<void>
declare const find: (id: string) => Promise<string>

describe('Method.Interval', () => {

  it('should take a method callable with a signal alone', () => {
    class Rates {

      @Method.Interval({ every_ms: 1_000 })
      async refresh (signal?: AbortSignal): Promise<void> {
        await Promise.resolve(signal)
      }

      @Method.Interval({ every_ms: 1_000 })
      static sweep (): void {
        return undefined
      }

    }

    expectTypeOf(Rates).toBeConstructibleWith()
  })

  it('should reject a method that needs other arguments', () => {
    class Users {

      // @ts-expect-error a run passes only a signal
      @Method.Interval({ every_ms: 1_000 })
      async find (id: string): Promise<string> {
        return id
      }

    }

    expectTypeOf(Users).toBeConstructibleWith()
  })

  it('should keep the function\'s type in Fn.Interval', () => {
    expectTypeOf(Fn.Interval({ every_ms: 1_000 })(poll)).toEqualTypeOf(poll)
    expectTypeOf(Fn.Interval({ every_ms: 1_000 })(watch)).toEqualTypeOf(watch)

    // @ts-expect-error a run passes only a signal
    Fn.Interval({ every_ms: 1_000 })(find)
  })

  it('should require every_ms', () => {
    // @ts-expect-error every_ms is required
    Method.Interval({ immediate: true })

    expectTypeOf(Method.Interval).toBeCallableWith({ every_ms: 1_000 })
  })

})
