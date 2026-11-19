import { describe, expectTypeOf, it } from 'vitest'

import { Method } from '..'

type Event = {
  app: string
}

describe('Method.Bulk', () => {

  it('should accept an async method taking the entries', () => {
    class Target {

      @Method.Bulk<Event>({ group_by: event => event.app })
      async track (events: Event[]): Promise<void> {
        await Promise.resolve(events)
      }

      @Method.Bulk({ amount: 10 })
      async send (entries: number[]): Promise<void> {
        await Promise.resolve(entries)
      }

    }

    expectTypeOf(new Target().track([])).toEqualTypeOf<Promise<void>>()
  })

  it('should reject a method with a result', () => {
    class Target {

      // @ts-expect-error the method returns Promise<void>
      @Method.Bulk({ amount: 10 })
      async send (entries: number[]): Promise<number> {
        return entries.length
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should reject a sync method', () => {
    class Target {

      // @ts-expect-error the method returns Promise<void>
      @Method.Bulk({ amount: 10 })
      send (entries: number[]): void {
        void entries
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should reject a method whose entries do not match group_by', () => {
    class Target {

      // @ts-expect-error the entries are Event[]
      @Method.Bulk<Event>({ group_by: event => event.app })
      async send (entries: number[]): Promise<void> {
        await Promise.resolve(entries)
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  describe('when shared is set', () => {

    it('should accept an async method taking the entries', () => {
      class Target {

        @Method.Bulk<Event>({
          group_by: event => event.app,
          shared: 'target.track',
          ttl_ms: 60_000,
        })
        async track (events: Event[]): Promise<void> {
          await Promise.resolve(events)
        }

      }

      expectTypeOf(new Target().track([])).toEqualTypeOf<Promise<void>>()
    })

    it('should reject a method with a result', () => {
      class Target {

        // @ts-expect-error the method returns Promise<void>
        @Method.Bulk({ shared: 'target.send' })
        async send (entries: number[]): Promise<number> {
          return entries.length
        }

      }

      expectTypeOf(Target).toBeConstructibleWith()
    })

  })

})
