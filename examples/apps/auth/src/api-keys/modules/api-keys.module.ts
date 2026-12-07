import type { DynamicModule, ExistingProvider } from '@nestjs/common'
import { Module } from '@nestjs/common'
import type { ApiKeyVerifyService } from '@packages/auth/api-key'
import { API_KEY_VERIFY_SERVICE } from '@packages/auth/api-key'
import { Method } from '@ts-foundation/core/decorators'

import { API_KEYS_SERVICE } from '../const/api-keys.const'
import { ApiKeysRepository } from '../entities/api-key/api-key.repository'
import type { ApiKeysService } from '../interfaces/api-keys.interfaces'
import { ApiKeysProvider } from '../providers/api-keys.provider'
import { ApiKeysController } from '../routes/client/api-keys.controller'

/**
 * @description The API keys of the app: their routes, the verify service the guard's `ApiKeyStrategyProvider` asks, and
 * `API_KEYS_SERVICE` for the app's scripts.
 */
@Module({})
export class ApiKeysModule {

  @Method.Instance()
  public static forRoot (): DynamicModule {
    return {
      module: ApiKeysModule,
      controllers: [
        ApiKeysController,
      ],
      providers: [
        ApiKeysProvider,
        ApiKeysRepository,

        // Services
        {
          provide: API_KEY_VERIFY_SERVICE,
          useExisting: ApiKeysProvider,
        } satisfies ExistingProvider<ApiKeyVerifyService>,
        {
          provide: API_KEYS_SERVICE,
          useExisting: ApiKeysProvider,
        } satisfies ExistingProvider<ApiKeysService>,
      ],
      exports: [
        API_KEY_VERIFY_SERVICE,
        API_KEYS_SERVICE,
      ],
    }
  }

}
