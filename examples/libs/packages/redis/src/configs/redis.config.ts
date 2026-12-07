import { ConfRegister } from '@packages/conf'
import { Field } from '@ts-foundation/schema'

import { REDIS_CONFIG } from '../const/redis.const'
import { RedisConfig } from '../types/redis.types'

class RedisJsonConfig implements RedisConfig {

  @Field.String({
    description: 'What every key starts with, the project\'s namespace and a colon when left out',
    optional: true,
    pattern: /^[^{}]+$/,
  })
  prefix?: string

  @Field.Url({
    description: 'The Redis server',
    protocols: ['redis:', 'rediss:'],
  })
  url: string

}

class RedisEnvConfig {

  @Field.Json({
    alias: 'REDIS_CONFIG_JSON',
    description: 'The Redis server and the prefix of its keys, as JSON',
    example: {
      prefix: 'some-project-local:',
      url: 'redis://localhost:6379',
    },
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
