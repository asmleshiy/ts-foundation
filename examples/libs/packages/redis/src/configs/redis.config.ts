import { ConfRegister } from '@packages/conf'
import { Field } from '@ts-foundation/schema'

import { REDIS_CONFIG } from '../const/redis.const'
import { RedisConfig } from '../types/redis.types'

class RedisJsonConfig implements RedisConfig {

  @Field.Url({ description: 'The Redis server' })
  url: string

}

class RedisEnvConfig {

  @Field.Json({
    alias: 'REDIS_CONFIG_JSON',
    description: 'The Redis server, as JSON',
    of: RedisJsonConfig,
    secret: true,
  })
  config: RedisJsonConfig

}

export const redisConfig = ConfRegister.fromClass({
  of: RedisEnvConfig,
  token: REDIS_CONFIG,
  transform: ({ config }): RedisConfig => config,
})
