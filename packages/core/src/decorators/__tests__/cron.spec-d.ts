import { describe, expectTypeOf, it } from 'vitest'

import { Fn, Method } from '..'

declare const poll: () => Promise<void>
declare const watch: (signal?: AbortSignal) => Promise<void>
declare const find: (id: string) => Promise<string>

describe('Method.Cron', () => {

  it('should take a method callable with a signal alone', () => {
    class Reports {

      @Method.Cron({ at: '0 9 * * *' })
      async daily (signal?: AbortSignal): Promise<void> {
        await Promise.resolve(signal)
      }

      @Method.Cron({
        at: '0 0 1 * *',
        tz: 'UTC',
      })
      static monthly (): void {
        return undefined
      }

    }

    expectTypeOf(Reports).toBeConstructibleWith()
  })

  it('should reject a method that needs other arguments', () => {
    class Users {

      // @ts-expect-error a run passes only a signal
      @Method.Cron({ at: '0 9 * * *' })
      async find (id: string): Promise<string> {
        return id
      }

    }

    expectTypeOf(Users).toBeConstructibleWith()
  })

  it('should keep the function\'s type in Fn.Cron', () => {
    expectTypeOf(Fn.Cron({ at: '0 9 * * *' })(poll)).toEqualTypeOf(poll)
    expectTypeOf(Fn.Cron({ at: '0 9 * * *' })(watch)).toEqualTypeOf(watch)

    // @ts-expect-error a run passes only a signal
    Fn.Cron({ at: '0 9 * * *' })(find)
  })

  it('should require at', () => {
    // @ts-expect-error at is required
    Method.Cron({ tz: 'UTC' })

    expectTypeOf(Method.Cron).toBeCallableWith({
      at: '0 9 * * *',
      shared: 'report',
      tz: 'Europe/Kyiv',
    })
  })

  it('should take a list, a function or a schedule with its zone as at', () => {
    expectTypeOf(Fn.Cron).toBeCallableWith({ at: ['0 9 * * MON-FRI', '0 11 * * SAT,SUN'] })
    expectTypeOf(Fn.Cron).toBeCallableWith({ at: () => '0 9 * * *' })
    expectTypeOf(Fn.Cron).toBeCallableWith({ at: () => [] })
    expectTypeOf(Fn.Cron).toBeCallableWith({
      at: () => ({
        at: ['0 9 * * *'],
        tz: 'Europe/Kyiv',
      }),
    })
  })

  it('should take catch_up_ms with shared only', () => {
    expectTypeOf(Fn.Cron).toBeCallableWith({
      at: '0 3 * * *',
      catch_up_ms: 3_600_000,
      shared: 'reports.nightly',
    })

    // @ts-expect-error catch_up_ms takes shared
    Fn.Cron({ at: '0 3 * * *', catch_up_ms: 3_600_000 })
  })

})
