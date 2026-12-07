import { ConfRegister } from '@packages/conf'
import { Field } from '@ts-foundation/schema'

import { DATABASE_CONFIG } from '../const/database.const'
import { DatabaseConfig } from '../types/database.types'

class DatabaseJsonConfig implements DatabaseConfig {

  @Field.Int({
    description: 'The most connections the pool opens, 10 when left out',
    min: 1,
    optional: true,
  })
  pool_max?: number

  @Field.Url({
    description: 'The PostgreSQL server and the app\'s database',
    protocols: ['postgres:', 'postgresql:'],
  })
  url: string

}

class DatabaseEnvConfig {

  @Field.Json({
    alias: 'DATABASE_CONFIG_JSON',
    description: 'The app\'s PostgreSQL database and the size of its pool, as JSON',
    example: {
      pool_max: 10,
      url: 'postgres://user:password@localhost:5432/app',
    },
    of: DatabaseJsonConfig,
    secret: true,
  })
  config: DatabaseJsonConfig

}

export const databaseConfig = ConfRegister.fromClass({
  of: DatabaseEnvConfig,
  token: DATABASE_CONFIG,
  transform: ({ config }): DatabaseConfig => config,
})
