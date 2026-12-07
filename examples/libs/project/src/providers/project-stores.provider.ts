import { Inject, Injectable } from '@nestjs/common'
import { Bootstrap } from '@packages/bootstrap'
import type { RedisService } from '@packages/redis'
import { REDIS_SERVICE } from '@packages/redis'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { RedisBusStore, redisStores } from '@ts-foundation/redis'

import { PROJECT_STORES_HOOK_PRIORITY, PROJECT_STORES_PREFIX } from '../const/project.const'

/**
 * @description Sets the library's stores on the app's Redis, their keys under the root prefix and
 * `PROJECT_STORES_PREFIX`, the bus subscribing on a connection of its own; `ProjectModule` disposes the library before
 * the connections close.
 */
@Injectable()
export class ProjectStoresProvider {

  constructor (
    @Inject(REDIS_SERVICE)
    private readonly redisService: RedisService,
  ) {}

  @Bootstrap.OnCreate({ priority: PROJECT_STORES_HOOK_PRIORITY })
  async onCreated (): Promise<void> {
    const { client } = this.redisService

    TsFoundation.setStore({
      ...redisStores({
        client,
        prefix: PROJECT_STORES_PREFIX,
      }),
      bus: new RedisBusStore({
        client,
        subscriber: await this.redisService.duplicate(),
      }),
    })
  }

}
