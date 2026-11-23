import type { DynamicModule } from '@nestjs/common'
import { ExistingProvider, Module } from '@nestjs/common'
import { ConfModule } from '@packages/conf'
import { Method } from '@ts-foundation/core/decorators'

import { debugConfig } from '../configs/debug.config'
import { DEBUG_SERVICE } from '../const/debug.const'
import type { DebugService } from '../interfaces/debug.interfaces'
import { DebugProvider } from '../providers/debug.provider'

@Module({})
export class DebugModule {

  @Method.Instance()
  public static forRoot (): DynamicModule {
    return {
      module: DebugModule,
      global: true,
      imports: [
        ConfModule.forFeature({ configs: [debugConfig] }),
      ],
      providers: [
        DebugProvider,

        // Services
        {
          provide: DEBUG_SERVICE,
          useExisting: DebugProvider,
        } satisfies ExistingProvider<DebugService>,
      ],
      exports: [
        DEBUG_SERVICE,
      ],
    }
  }

}
