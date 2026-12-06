import type { DynamicModule } from '@nestjs/common'
import { Module } from '@nestjs/common'
import { Method } from '@ts-foundation/core/decorators'

import { UsersModule } from '../../users/modules/users.module'
import { KeyCreateCommand } from '../commands/key-create.command'

import { ApiKeysModule } from './api-keys.module'

/**
 * @description The CLI commands of the API keys, imported by the CLI only, so the served app never creates them.
 * `ApiKeysModule` and `UsersModule` are imported again, the same instances, for `API_KEYS_SERVICE` and the owner's
 * lookup through `USERS_SERVICE`.
 */
@Module({})
export class ApiKeysCommandsModule {

  @Method.Instance()
  public static forRoot (): DynamicModule {
    return {
      module: ApiKeysCommandsModule,
      imports: [
        ApiKeysModule.forRoot(),
        UsersModule.forRoot(),
      ],
      providers: [
        KeyCreateCommand,
      ],
    }
  }

}
