import type { DynamicModule, ExistingProvider } from '@nestjs/common'
import { Module } from '@nestjs/common'
import type { SessionVerifyService } from '@packages/auth/session'
import { SESSION_VERIFY_SERVICE } from '@packages/auth/session'
import { Method } from '@ts-foundation/core/decorators'

import { SESSIONS_SERVICE } from '../const/sessions.const'
import { SessionsRepository } from '../entities/session/session.repository'
import type { SessionsService } from '../interfaces/sessions.interfaces'
import { SessionsProvider } from '../providers/sessions.provider'
import { SessionsController } from '../routes/client/sessions.controller'

/**
 * @description The sessions of the app: their routes, the verify service the guard's `SessionStrategyProvider` asks,
 * and `SESSIONS_SERVICE` for the users a disabling ends the sessions of.
 */
@Module({})
export class SessionsModule {

  @Method.Instance()
  public static forRoot (): DynamicModule {
    return {
      module: SessionsModule,
      controllers: [
        SessionsController,
      ],
      providers: [
        SessionsProvider,
        SessionsRepository,

        // Services
        {
          provide: SESSION_VERIFY_SERVICE,
          useExisting: SessionsProvider,
        } satisfies ExistingProvider<SessionVerifyService>,
        {
          provide: SESSIONS_SERVICE,
          useExisting: SessionsProvider,
        } satisfies ExistingProvider<SessionsService>,
      ],
      exports: [
        SESSION_VERIFY_SERVICE,
        SESSIONS_SERVICE,
      ],
    }
  }

}
