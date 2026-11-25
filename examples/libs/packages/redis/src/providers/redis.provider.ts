import { Inject, Injectable, OnApplicationShutdown } from '@nestjs/common'
import type { BootstrapHookArgs } from '@packages/bootstrap'
import { Bootstrap } from '@packages/bootstrap'
import type { ConfService } from '@packages/conf'
import { CONF_SERVICE } from '@packages/conf'
import { TypeFailure } from '@ts-foundation/core/exceptions'
import { Redis } from 'ioredis'

import { REDIS_CONFIG, REDIS_HOOK_PRIORITY } from '../const/redis.const'
import { RedisService } from '../interfaces/redis.interfaces'
import { RedisConfig, RedisPrefixArgs } from '../types/redis.types'
import { prefixedOf } from '../utils/prefixed'

/**
 * @description Owns the app's one Redis connection: its `Bootstrap.OnCreate` hook sets the root prefix, the project's
 * namespace and a colon, and connects, so an unreachable server stops the startup. Its own `client` keeps keys under
 * the root; `RedisFeatureProvider`s share the connection under their paths. Every connection closes on shutdown, one
 * that never got ready dropped rather than quit.
 */
@Injectable()
export class RedisProvider implements RedisService, OnApplicationShutdown {

  private readonly clients: Redis[] = []

  private readonly prefixed: Map<string, Redis> = new Map()

  private main?: Redis

  private root?: string

  constructor (
    @Inject(CONF_SERVICE)
    private readonly confService: ConfService,
  ) {}

  private get config (): RedisConfig {
    return this.confService.get<RedisConfig>(REDIS_CONFIG)
  }

  private get connection (): Redis {
    this.main ??= this.track(new Redis(this.config.url, { lazyConnect: true }))

    return this.main
  }

  get client (): Redis {
    return this.clientOf({ prefix: this.prefix })
  }

  get prefix (): string {
    if (this.root === undefined) throw new TypeFailure({ message: 'Redis is reachable once the app is created' })

    return this.root
  }

  @Bootstrap.OnCreate({ priority: REDIS_HOOK_PRIORITY })
  async onCreated ({ project }: BootstrapHookArgs): Promise<void> {
    this.root = `${ project.namespace }:`

    await this.connection.connect()
  }

  clientOf ({ prefix }: RedisPrefixArgs): Redis {
    const known = this.prefixed.get(prefix)

    if (known) return known

    const client = prefixedOf({
      client: this.connection,
      prefix,
    })

    this.prefixed.set(prefix, client)

    return client
  }

  async duplicate (): Promise<Redis> {
    return this.duplicateOf({ prefix: this.prefix })
  }

  async duplicateOf ({ prefix }: RedisPrefixArgs): Promise<Redis> {
    const duplicated = this.track(this.connection.duplicate({
      keyPrefix: prefix,
      lazyConnect: true,
    }))

    await duplicated.connect()

    return duplicated
  }

  async onApplicationShutdown (): Promise<void> {
    await Promise.all(this.clients.map(async client => {
      if (client.status !== 'ready') return client.disconnect()

      await client.quit()
    }))
  }

  private track (client: Redis): Redis {
    this.clients.push(client)

    return client
  }

}
