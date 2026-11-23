import type { DynamicModule } from '@nestjs/common'
import { ExistingProvider, Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { Method } from '@ts-foundation/core/decorators'

import { CONF_MANAGER, CONF_SERVICE } from '../const/conf.const'
import type { ConfManager, ConfService } from '../interfaces/conf.interfaces'
import { ConfProvider } from '../providers/conf.provider'
import type { ConfForFeatureArgs, ConfForRootArgs } from '../types/conf.types'

/**
 * @description The library's `Config` checks the variables before Nest starts, so `ConfigModule` has no `validate`.
 */
@Module({})
export class ConfModule {

  @Method.Instance()
  public static forRoot (args?: ConfForRootArgs): DynamicModule {
    const { configs = [] } = args || {}

    return {
      module: ConfModule,
      global: true,
      imports: [
        ConfigModule.forRoot({
          cache: true,
          isGlobal: true,
          load: configs,
        }),
      ],
      providers: [
        ConfProvider,

        // Services
        {
          provide: CONF_MANAGER,
          useExisting: ConfProvider,
        } satisfies ExistingProvider<ConfManager>,

        {
          provide: CONF_SERVICE,
          useExisting: ConfProvider,
        } satisfies ExistingProvider<ConfService>,
      ],
      exports: [
        CONF_MANAGER,
        CONF_SERVICE,
      ],
    }
  }

  public static forFeature ({ configs }: ConfForFeatureArgs): DynamicModule {
    return {
      module: ConfModule,
      imports: configs.map(config => ConfigModule.forFeature(config)),
    }
  }

}
