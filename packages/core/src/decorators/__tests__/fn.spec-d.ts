import { describe, expectTypeOf, it } from 'vitest'

import { Fn } from '..'

type Find = (id: string, page: number) => Promise<string>

declare const find: Find
declare const read: (id: string) => number
declare const init: () => Promise<void>
declare const send: (entries: string[]) => Promise<void>
declare const maybe: () => Promise<string | undefined>

describe('Fn', () => {

  it('should return a wrapper of the function type', () => {
    expectTypeOf(Fn.Retry()(find)).toEqualTypeOf<Find>()
    expectTypeOf(Fn.HashTable()(read)).toEqualTypeOf<(id: string) => number>()
    expectTypeOf(Fn.TryCatch()(read)).toEqualTypeOf<(id: string) => number>()
  })

  it('should reject a sync function where the decorator needs an async one', () => {
    // @ts-expect-error Retry takes an async function
    Fn.Retry()(read)

    // @ts-expect-error Throttle takes an async function
    Fn.Throttle()(read)

    const shared = {
      shared: 'fn.read',
      ttl_ms: 1_000,
    }

    // @ts-expect-error a shared Instance takes an async function, even with its args in a variable
    Fn.Instance(shared)(read)

    // @ts-expect-error a shared HashTable takes an async function, even with its args in a variable
    Fn.HashTable(shared)(read)

    expectTypeOf(Fn.Delay()(find)).toEqualTypeOf<Find>()
  })

  it('should take only a void function in Once', () => {
    expectTypeOf(Fn.Once()(init)).toEqualTypeOf<() => Promise<void>>()

    // @ts-expect-error Once takes a void function
    Fn.Once()(find)
  })

  it('should take in Single() only a function whose promise can resolve to undefined', () => {
    expectTypeOf(Fn.Single()(maybe)).toEqualTypeOf<() => Promise<string | undefined>>()
    expectTypeOf(Fn.Single({ error: true })(find)).toEqualTypeOf<Find>()

    // @ts-expect-error a skipped call resolves to undefined
    Fn.Single()(find)
  })

  it('should take in Bulk only a function sending an array of entries', () => {
    expectTypeOf(Fn.Bulk<string>()(send)).toEqualTypeOf<(entries: string[]) => Promise<void>>()

    // @ts-expect-error Bulk<number> sends numbers
    Fn.Bulk<number>()(send)
  })

  it('should check logging.args and resolve of TryCatch against the function', () => {
    expectTypeOf(Fn.TryCatch({
      logging: {
        args: (id: string) => ({ id }),
      },
    })(find)).toEqualTypeOf<Find>()
    expectTypeOf(Fn.TryCatch({ resolve: () => '' })(find)).toEqualTypeOf<Find>()

    const paged = Fn.TryCatch({
      logging: {
        args: (page: number) => ({ page }),
      },
    })

    // @ts-expect-error args takes a number, the function a string
    paged(find)

    // @ts-expect-error resolve returns a number, the function a string
    Fn.TryCatch({ resolve: () => 1 })(find)

    expectTypeOf(Fn.TryCatch({ resolve: (e, id: string) => id })(find)).toEqualTypeOf<Find>()

    // @ts-expect-error resolve takes a number, the function a string
    Fn.TryCatch({ resolve: (e, page: number) => String(page) })(find)
  })

})
