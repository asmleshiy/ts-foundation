import { describe, expectTypeOf, it } from 'vitest'

import { Fn, Method } from '..'
import { StandardSchemaLike } from '../lib/method.types'

declare const toNumber: StandardSchemaLike<number>
type User = {
  name: string
}

declare const toUser: StandardSchemaLike<User>

describe('Method.Args', () => {

  it('should take a method whose parameters take what the entries give', () => {
    class Users {

      @Method.Args({ of: [toUser, toNumber, (value: unknown) => String(value)] })
      async create (user: User, count: number, label: string, signal?: AbortSignal): Promise<void> {
        await Promise.resolve([user, count, label, signal])
      }

      @Method.Args({ of: [undefined, toNumber] })
      update (id: string, count?: number): void {
        return void [id, count]
      }

    }

    expectTypeOf(Users).toBeConstructibleWith()
  })

  it('should reject a parameter that cannot take what its entry gives', () => {
    class Users {

      // @ts-expect-error the first entry gives a number
      @Method.Args({ of: [toNumber] })
      find (id: string): void {
        return void id
      }

    }

    expectTypeOf(Users).toBeConstructibleWith()

    const mapped = Fn.Args({ of: [toUser] })

    // @ts-expect-error the entry gives a user
    mapped((count: number) => count)

    expectTypeOf(mapped((user: User) => user.name)).toEqualTypeOf<(user: User) => string>()
  })

  it('should check entries against a rest parameter', () => {
    const mapped = Fn.Args({ of: [toNumber, toNumber] })

    expectTypeOf(mapped((...counts: number[]) => counts.length)).toEqualTypeOf<(...counts: number[]) => number>()

    // @ts-expect-error the entries give numbers
    mapped((...names: string[]) => names.length)
  })

  it('should reject entries past the parameters', () => {
    const mapped = Fn.Args({ of: [toNumber, toNumber] })

    // @ts-expect-error the function has one parameter
    mapped((count: number) => count)

    expectTypeOf(mapped((count: number, more: number) => count + more)).toBeFunction()
  })

})
