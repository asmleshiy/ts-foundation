import type { DynamicModule, ExistingProvider } from '@nestjs/common'
import { Module } from '@nestjs/common'
import { Method } from '@ts-foundation/core/decorators'

import { ApiKeysModule } from '../../api-keys'
import { SessionsModule } from '../../sessions'
import { USERS_SERVICE } from '../const/users.const'
import { UsersRepository } from '../entities/user/user.repository'
import type { UsersService } from '../interfaces/users.interfaces'
import { UsersProvider } from '../providers/users.provider'
import { UsersController } from '../routes/client/users.controller'

/**
 * @description The users of the app: their routes, and `USERS_SERVICE` for the app's scripts. `ApiKeysModule` and
 * `SessionsModule` are imported, the same instances, for the keys and sessions a disabled user loses.
 */
@Module({})
export class UsersModule {

  @Method.Instance()
  public static forRoot (): DynamicModule {
    return {
      module: UsersModule,
      imports: [
        ApiKeysModule.forRoot(),
        SessionsModule.forRoot(),
      ],
      controllers: [
        UsersController,
      ],
      providers: [
        UsersProvider,
        UsersRepository,

        // Services
        {
          provide: USERS_SERVICE,
          useExisting: UsersProvider,
        } satisfies ExistingProvider<UsersService>,
      ],
      exports: [
        USERS_SERVICE,
      ],
    }
  }

}
