import { describe, expectTypeOf, it } from 'vitest'

import { Fn, Method } from '..'
import { Out, Output } from '../../operators'
import { StandardSchemaLike } from '../lib/method.types'

type Named = {
  name: string
}

type Page = {
  items: Named[]
}

type Find = (id: string) => Promise<Named>

declare const context: ClassMethodDecoratorContext<unknown, () => Promise<number>>
declare const find: Find
declare const named: StandardSchemaLike<Named>
declare const count: StandardSchemaLike<number>

const upper = (user: Named): Named => ({ name: user.name.toUpperCase() })

describe('Method.Return', () => {

  it('should accept an of giving the result type, sync or awaited', () => {
    class Target {

      @Method.Return({ of: named })
      async find (): Promise<Named> {
        return { name: '' }
      }

      @Method.Return({ of: upper })
      read (): Named {
        return { name: '' }
      }

    }

    expectTypeOf(new Target().find()).toEqualTypeOf<Promise<Named>>()
    expectTypeOf(new Target().read()).toEqualTypeOf<Named>()
  })

  it('should reject an of that does not give the result type', () => {
    class Target {

      // @ts-expect-error of must give the result type of the method
      @Method.Return({ of: count })
      async find (): Promise<Named> {
        return { name: '' }
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should accept Output.wrap on a method returning an Output', () => {
    class Target {

      @Method.Return({
        of: named,
        wrap: Output.wrap,
      })
      async find (): Out<Named> {
        return Output.from({ name: '' })
      }

    }

    expectTypeOf(new Target().find()).toEqualTypeOf<Out<Named>>()
  })

  it('should reject Output.wrap on a method not returning an Output', () => {
    class Target {

      // @ts-expect-error wrap must take the result of the method
      @Method.Return({
        of: named,
        wrap: Output.wrap,
      })
      async find (): Promise<Named> {
        return { name: '' }
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should accept a wrap without set, which only validates', () => {
    class Target {

      @Method.Return({
        of: named,
        wrap: { get: (page: Page): Named | undefined => page.items[0] },
      })
      async list (): Promise<Page> {
        return { items: [] }
      }

    }

    expectTypeOf(new Target().list()).toEqualTypeOf<Promise<Page>>()
  })

  it('should reject a set that does not give the result type', () => {
    class Target {

      // @ts-expect-error set must give the result type of the method
      @Method.Return({
        of: named,
        wrap: {
          get: (page: Page): Named | undefined => page.items[0],
          set: (user: Named): Named => user,
        },
      })
      async list (): Promise<Page> {
        return { items: [] }
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should apply the same rules to the standard form', () => {
    const pull = async (): Promise<number> => 1

    // @ts-expect-error of must give the result type of the method
    Method.Return({ of: named })(pull, context)

    expectTypeOf(Method.Return).toBeCallableWith({ of: count })
  })

})

describe('Fn.Return', () => {

  it('should keep the type of the function', () => {
    expectTypeOf(Fn.Return({ of: named })(find)).toEqualTypeOf<Find>()
  })

  it('should reject an of that does not give the result type', () => {
    // @ts-expect-error of must give the result type of the function
    Fn.Return({ of: count })(find)

    expectTypeOf(Fn.Return).toBeCallableWith({ of: named })
  })

})
