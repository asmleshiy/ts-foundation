import type { Redis } from 'ioredis'

export type RedisConfig = {
  url: string
}

export type RedisForFeatureArgs = {
  path: string
}

export type RedisPrefixArgs = {
  prefix: string
}

export type RedisPrefixedArgs = {
  client: Redis
  prefix: string
}
