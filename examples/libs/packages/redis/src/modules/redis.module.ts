import { randomUUID } from 'node:crypto'

import type { DynamicModule } from '@nestjs/common'
import { ExistingProvider, Module } from '@nestjs/common'
import { ConfModule } from '@packages/conf'
import { Method } from '@ts-foundation/core/decorators'

import { redisConfig } from '../configs/redis.config'
import { REDIS_MODULE_ID, REDIS_PATH, REDIS_SERVICE } from '../const/redis.const'
import type { RedisService } from '../interfaces/redis.interfaces'
import { RedisFeatureProvider } from '../providers/redis-feature.provider'
import { RedisProvider } from '../providers/redis.provider'
import type { RedisForFeatureArgs } from '../types/redis.types'
import { checkPath } from '../utils/prefixed'

/**
 * @description `forRoot()` opens the app's connection and gives every module `REDIS_SERVICE` under the root prefix; a
 * module importing `forFeature({ path })` gets its own `REDIS_SERVICE` instead, under the root and its path, since Nest
 * reads a module's imports before the global modules.
 */
@Module({})
export class RedisModule {

  @Method.Instance()
  public static forRoot (): DynamicModule {
    return {
      module: RedisModule,
      global: true,
      imports: [
        ConfModule.forFeature({ configs: [redisConfig] }),
      ],
      providers: [
        RedisProvider,

        // Services
        {
          provide: REDIS_SERVICE,
          useExisting: RedisProvider,
        } satisfies ExistingProvider<RedisService>,
      ],
      exports: [
        RedisProvider,
        REDIS_SERVICE,
      ],
    }
  }

  public static forFeature ({ path }: RedisForFeatureArgs): DynamicModule {
    checkPath(path)

    return {
      module: RedisModule,
      providers: [
        {
          provide: REDIS_MODULE_ID,
          useValue: randomUUID(),
        },
        {
          provide: REDIS_PATH,
          useValue: path,
        },
        RedisFeatureProvider,

        // Services
        {
          provide: REDIS_SERVICE,
          useExisting: RedisFeatureProvider,
        } satisfies ExistingProvider<RedisService>,
      ],
      exports: [
        REDIS_SERVICE,
      ],
    }
  }

}
