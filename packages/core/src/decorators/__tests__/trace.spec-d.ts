import { describe, expectTypeOf, it } from 'vitest'

import { Fn, Method } from '..'
import { TsFoundation } from '../../lifecycle'

type Find = (id: string, page: number) => Promise<string>

declare const find: Find

describe('Method.Trace', () => {

  it('should take attributes picked from the method\'s arguments', () => {
    class Target {

      @Method.Trace({ attributes: (id: string, page: number) => ({ id, page }) })
      async find (id: string, page: number): Promise<string> {
        return `${ id }:${ page }`
      }

    }

    expectTypeOf(new Target().find).toEqualTypeOf<(id: string, page: number) => Promise<string>>()
  })

  it('should reject attributes that do not take the method\'s arguments', () => {
    class Target {

      // @ts-expect-error attributes must take the arguments of the method
      @Method.Trace({ attributes: (id: number) => ({ id }) })
      read (id: string): string {
        return id
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should keep the function\'s type in Fn.Trace', () => {
    expectTypeOf(Fn.Trace()(find)).toEqualTypeOf<Find>()
    expectTypeOf(Fn.Trace({ attributes: (id: string) => ({ id }) })(find)).toEqualTypeOf<Find>()

    // @ts-expect-error attributes must take the arguments of the function
    Fn.Trace({ attributes: (id: boolean) => ({ id }) })(find)
  })

  it('should be bound to a scope', () => {
    expectTypeOf(TsFoundation.newScope({ name: 'billing' }).Method.Trace).toEqualTypeOf<typeof Method.Trace>()
  })

})
