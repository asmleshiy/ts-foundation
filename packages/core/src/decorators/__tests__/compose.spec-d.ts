import { describe, expectTypeOf, it } from 'vitest'

import { Fn } from '..'

type Find = (id: string, page: number) => Promise<string>

declare const find: Find
declare const read: (id: string) => number
declare const send: (entries: string[]) => Promise<void>

describe('Fn.compose', () => {

  it('should return the function\'s type', () => {
    expectTypeOf(Fn.compose(Fn.TryCatch(), Fn.Retry(), find)).toEqualTypeOf<Find>()
    expectTypeOf(Fn.compose(Fn.HashTable(), read)).toEqualTypeOf<(id: string) => number>()
  })

  it('should reject a wrapper that does not accept the function', () => {
    // @ts-expect-error Retry takes an async function
    Fn.compose(Fn.TryCatch(), Fn.Retry(), read)

    // @ts-expect-error BulkEmitter<number> sends numbers
    Fn.compose(Fn.BulkEmitter<number>(), send)

    // @ts-expect-error Once takes a void function
    Fn.compose(Fn.Once(), find)

    expectTypeOf(Fn.compose(Fn.BulkEmitter<string>(), send)).toEqualTypeOf<(entries: string[]) => Promise<void>>()
  })

  it('should require a wrapper', () => {
    // @ts-expect-error at least one wrapper
    Fn.compose(find)

    expectTypeOf(Fn.compose).toBeFunction()
  })

})
