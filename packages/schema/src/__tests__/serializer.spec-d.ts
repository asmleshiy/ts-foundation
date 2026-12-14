import { Fn } from '@ts-foundation/core/decorators'
import { describe, expectTypeOf, it } from 'vitest'

import {
  Field,
  Schema,
  SchemaSerializer,
} from '..'

class User {

  @Field.String()
  name: string

}

declare const loadUser: () => Promise<User>
declare const loadUsers: () => Promise<User[]>
declare const loadName: () => Promise<string>

describe('Schema.serializer', () => {

  it('should work on the type of of', () => {
    expectTypeOf(Schema.serializer({ of: User })).toEqualTypeOf<SchemaSerializer<User>>()
    expectTypeOf(Schema.serializer({ of: Field.Array({ of: User }) })).toEqualTypeOf<SchemaSerializer<User[]>>()
  })

  it('should fit the shared of a cache whose method gives that type', () => {
    expectTypeOf(Fn.Instance({
      shared: {
        key: 'users.one',
        ...Schema.serializer({ of: User }),
      },
      ttl_ms: 1_000,
    })(loadUser)).toEqualTypeOf(loadUser)
    expectTypeOf(Fn.Instance({
      shared: {
        key: 'users.all',
        ...Schema.serializer({ of: Field.Array({ of: User }) }),
      },
      ttl_ms: 1_000,
    })(loadUsers)).toEqualTypeOf(loadUsers)

    const cached = Fn.Instance({
      shared: {
        key: 'users.one',
        ...Schema.serializer({ of: User }),
      },
      ttl_ms: 1_000,
    })

    // @ts-expect-error the serializer works on users
    cached(loadName)
  })

})
