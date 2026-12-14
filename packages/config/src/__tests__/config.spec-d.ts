import { Field } from '@ts-foundation/schema'
import { describe, expectTypeOf, it } from 'vitest'

import { Config, ConfigHandle } from '..'

class DbConfig {

  @Field.String({ alias: 'DB_HOST' })
  host: string

}

describe('Config.register', () => {

  it('should give a handle of the class', () => {
    expectTypeOf(Config.register({ of: DbConfig })).toEqualTypeOf<ConfigHandle<DbConfig>>()
    expectTypeOf(Config.register({ of: DbConfig }).get()).toEqualTypeOf<DbConfig>()
  })

  it('should take variables as strings', () => {
    Config.register({
      of: DbConfig,
      // @ts-expect-error a variable is a string
      source: { DB_PORT: 5432 },
    })

    expectTypeOf(Config.register).toBeCallableWith({
      of: DbConfig,
      source: { DB_PORT: '5432' },
    })
  })

})
