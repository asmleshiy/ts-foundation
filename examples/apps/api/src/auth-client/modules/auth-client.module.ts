import { HttpModule } from '@nestjs/axios'
import type { DynamicModule, ExistingProvider } from '@nestjs/common'
import { Module } from '@nestjs/common'
import type { ApiKeyVerifyService } from '@packages/auth/api-key'
import { API_KEY_VERIFY_SERVICE } from '@packages/auth/api-key'
import type { SessionVerifyService } from '@packages/auth/session'
import { SESSION_VERIFY_SERVICE } from '@packages/auth/session'
import type { ConfService } from '@packages/conf'
import { CONF_SERVICE, ConfModule } from '@packages/conf'
import { Method } from '@ts-foundation/core/decorators'

import { authClientConfig, authClientHttpConfigOf } from '../configs/auth-client.config'
import { AUTH_CLIENT_CONFIG, AUTH_CLIENT_SERVICE } from '../const/auth-client.const'
import type { AuthClientService } from '../interfaces/auth-client.interfaces'
import { AuthClientSessionVerifyProvider } from '../providers/auth-client-session-verify.provider'
import { AuthClientVerifyProvider } from '../providers/auth-client-verify.provider'
import { AuthClientProvider } from '../providers/auth-client.provider'
import type { AuthClientConfig } from '../types/auth-client.types'

/**
 * @description `auth`, asked over HTTP at `AUTH_CLIENT_URL`: its API as `AUTH_CLIENT_SERVICE`, and the verify services
 * of this app's guard on top of it as `API_KEY_VERIFY_SERVICE` and `SESSION_VERIFY_SERVICE`.
 */
@Module({})
export class AuthClientModule {

  @Method.Instance()
  public static forRoot (): DynamicModule {
    return {
      module: AuthClientModule,
      imports: [
        ConfModule.forFeature({ configs: [authClientConfig] }),
        HttpModule.registerAsync({
          inject: [CONF_SERVICE],
          useFactory: (confService: ConfService) => authClientHttpConfigOf(
            confService.get<AuthClientConfig>(AUTH_CLIENT_CONFIG),
          ),
        }),
      ],
      providers: [
        AuthClientProvider,
        AuthClientSessionVerifyProvider,
        AuthClientVerifyProvider,

        // Services
        {
          provide: AUTH_CLIENT_SERVICE,
          useExisting: AuthClientProvider,
        } satisfies ExistingProvider<AuthClientService>,
        {
          provide: API_KEY_VERIFY_SERVICE,
          useExisting: AuthClientVerifyProvider,
        } satisfies ExistingProvider<ApiKeyVerifyService>,
        {
          provide: SESSION_VERIFY_SERVICE,
          useExisting: AuthClientSessionVerifyProvider,
        } satisfies ExistingProvider<SessionVerifyService>,
      ],
      exports: [
        API_KEY_VERIFY_SERVICE,
        AUTH_CLIENT_SERVICE,
        SESSION_VERIFY_SERVICE,
      ],
    }
  }

}
