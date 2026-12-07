import { Inject, Injectable } from '@nestjs/common'
import type { Redis } from 'ioredis'

import { REDIS_PATH } from '../const/redis.const'
import { RedisService } from '../interfaces/redis.interfaces'

import { RedisProvider } from './redis.provider'

/**
 * @description The `REDIS_SERVICE` of a module importing `RedisModule.forFeature({ path })`: the app's connection, keys
 * under the root prefix and `<path>:`.
 */
@Injectable()
export class RedisFeatureProvider implements RedisService {

  constructor (
    @Inject(REDIS_PATH)
    private readonly path: string,
    private readonly redisProvider: RedisProvider,
  ) {}

  private get prefix (): string {
    return `${ this.redisProvider.prefix }${ this.path }:`
  }

  get client (): Redis {
    return this.redisProvider.clientOf({ prefix: this.prefix })
  }

  async duplicate (): Promise<Redis> {
    return this.redisProvider.duplicateOf({ prefix: this.prefix })
  }

}
