import type { BeforeApplicationShutdown } from '@nestjs/common'
import { Injectable } from '@nestjs/common'
import {
  DiscoveryService,
  MetadataScanner,
  Reflector,
} from '@nestjs/core'
import { Method } from '@ts-foundation/core/decorators'
import { Resolve } from '@ts-foundation/core/operators'

import {
  HOOK_TIMEOUT_MS,
  ON_CREATE,
  ON_RUNNING,
} from '../const/bootstrap.const'
import type { BootstrapManager } from '../interfaces/bootstrap.interfaces'
import type {
  BootstrapAppArgs,
  BootstrapHook,
  BootstrapHookArgs,
} from '../types/bootstrap.types'
import { bootstrapProjectOf } from '../utils/bootstrap-project'
import { setBootstrapRunning } from '../utils/bootstrap-running'

type Hook = {
  call: BootstrapHook
  name: string
  priority: number
}

type HookCall = {
  args: BootstrapHookArgs
  hook: Hook
}

type HooksArgs = {
  key: symbol
}

type HooksInArgs = {
  instance: unknown
  key: symbol
}

@Injectable()
export class BootstrapProvider implements BeforeApplicationShutdown, BootstrapManager {

  constructor (
    private readonly discovery: DiscoveryService,
    private readonly metadataScanner: MetadataScanner,
    private readonly reflector: Reflector,
  ) {}

  @Method.Once()
  async created ({ app, settings }: BootstrapAppArgs): Promise<void> {
    const args = {
      app,
      project: bootstrapProjectOf(settings),
    }

    for (const hook of this.hooksOf({ key: ON_CREATE })) {
      await this.create({ args, hook })
    }
  }

  @Method.Once()
  async running ({ app, settings }: BootstrapAppArgs): Promise<void> {
    const args = {
      app,
      project: bootstrapProjectOf(settings),
    }

    setBootstrapRunning(true)

    for (const hook of this.hooksOf({ key: ON_RUNNING })) {
      await this.run({ args, hook })
    }
  }

  beforeApplicationShutdown (): void {
    setBootstrapRunning(false)
  }

  @Method.Timeout({ timeout_ms: HOOK_TIMEOUT_MS })
  private async create ({ args, hook }: HookCall): Promise<void> {
    await hook.call(args)
  }

  @Method.TryCatch({
    logging: {
      args: ({ hook }: HookCall) => ({ hook: hook.name }),
    },
    resolve: Resolve.asVoid,
  })
  @Method.Timeout({ timeout_ms: HOOK_TIMEOUT_MS })
  private async run ({ args, hook }: HookCall): Promise<void> {
    await hook.call(args)
  }

  private hooksOf ({ key }: HooksArgs): Hook[] {
    return this.discovery
      .getProviders()
      .filter(({ isAlias }) => !isAlias)
      .flatMap(({ instance }) => this.hooksIn({ instance, key }))
      .sort((first, second) => first.priority - second.priority)
  }

  private hooksIn ({ instance, key }: HooksInArgs): Hook[] {
    if (typeof instance !== 'object' || instance === null) return []

    return this.metadataScanner
      .getAllMethodNames(Object.getPrototypeOf(instance))
      .flatMap((method): Hook[] => {
        const handler: unknown = Reflect.get(instance, method)

        if (typeof handler !== 'function') return []

        const priority = this.reflector.get<number | undefined>(key, handler)

        if (priority === undefined) return []

        return [{
          call: args => Reflect.apply(handler, instance, [args]),
          name: `${ instance.constructor.name }.${ method }`,
          priority,
        }]
      })
  }

}
