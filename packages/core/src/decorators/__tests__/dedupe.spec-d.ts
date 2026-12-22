import { describe, expectTypeOf, it } from 'vitest'

import { Fn, Method } from '..'

type Event = { id: string }

declare const handle: (id: string) => Promise<void>
declare const fetchOne: (id: string) => Promise<string>
declare const send: (events: Event[], tag: string) => Promise<number | undefined>
declare const sendOne: (event: Event) => Promise<void>

describe('Method.Dedupe', () => {

  it('should take a method whose arguments key takes', () => {
    class Handler {

      @Method.Dedupe({
        key: (id: string) => id,
        ttl_ms: 60_000,
      })
      async handle (id: string): Promise<void> {
        await Promise.resolve(id)
      }

      @Method.Dedupe({
        entries: (event: Event) => event.id,
        shared: 'events',
        ttl_ms: 60_000,
      })
      async send (events: Event[]): Promise<void> {
        await Promise.resolve(events)
      }

    }

    expectTypeOf(Handler).toBeConstructibleWith()
  })

  it('should keep the function\'s type in Fn.Dedupe', () => {
    expectTypeOf(Fn.Dedupe({
      key: (id: string) => id,
      ttl_ms: 60_000,
    })(handle)).toEqualTypeOf(handle)
    expectTypeOf(Fn.Dedupe({
      entries: (event: Event) => event.id,
      ttl_ms: 60_000,
    })(send)).toEqualTypeOf(send)
  })

  it('should require a promise that can resolve to undefined, unless error is true', () => {
    Fn.Dedupe({
      key: (id: string) => id,
      ttl_ms: 60_000,
    // @ts-expect-error a skipped call resolves to undefined
    })(fetchOne)

    expectTypeOf(Fn.Dedupe({
      error: true,
      key: (id: string) => id,
      ttl_ms: 60_000,
    })(fetchOne)).toEqualTypeOf(fetchOne)
  })

  it('should reject a key that takes other arguments', () => {
    Fn.Dedupe({
      key: (id: number) => String(id),
      ttl_ms: 60_000,
    // @ts-expect-error key must take the method's arguments
    })(handle)
  })

  it('should reject entries on a method whose first parameter is not an array of them', () => {
    Fn.Dedupe({
      entries: (event: Event) => event.id,
      ttl_ms: 60_000,
    // @ts-expect-error the first parameter must be an array
    })(sendOne)

    Fn.Dedupe({
      entries: (event: { key: number }) => String(event.key),
      ttl_ms: 60_000,
    // @ts-expect-error entries must take the items of the array
    })(send)
  })

  it('should take key or entries, not both, and max_keys without shared only', () => {
    Fn.Dedupe({
      entries: (event: Event) => event.id,
      // @ts-expect-error key or entries, not both
      key: (id: string) => id,
      ttl_ms: 60_000,
    })

    Fn.Dedupe({
      // @ts-expect-error max_keys is local only
      key: (id: string) => id,
      max_keys: 100,
      shared: 'orders',
      ttl_ms: 60_000,
    })

    // @ts-expect-error ttl_ms is required
    Fn.Dedupe({ key: (id: string) => id })
  })

})
