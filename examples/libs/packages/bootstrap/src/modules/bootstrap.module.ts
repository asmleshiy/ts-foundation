import type { DynamicModule } from '@nestjs/common'
import { ExistingProvider, Module } from '@nestjs/common'
import { DiscoveryModule } from '@nestjs/core'
import { Method } from '@ts-foundation/core/decorators'

import { BOOTSTRAP_MANAGER } from '../const/bootstrap.const'
import type { BootstrapManager } from '../interfaces/bootstrap.interfaces'
import { BootstrapProvider } from '../providers/bootstrap.provider'

@Module({})
export class BootstrapModule {

  @Method.Instance()
  public static forRoot (): DynamicModule {
    return {
      module: BootstrapModule,
      global: true,
      imports: [
        DiscoveryModule,
      ],
      providers: [
        BootstrapProvider,

        // Services
        {
          provide: BOOTSTRAP_MANAGER,
          useExisting: BootstrapProvider,
        } satisfies ExistingProvider<BootstrapManager>,
      ],
      exports: [
        BOOTSTRAP_MANAGER,
      ],
    }
  }

}
