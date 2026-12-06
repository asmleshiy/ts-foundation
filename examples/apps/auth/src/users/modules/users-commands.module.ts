import type { DynamicModule } from '@nestjs/common'
import { Module } from '@nestjs/common'
import { Method } from '@ts-foundation/core/decorators'

import { UserCreateCommand } from '../commands/user-create.command'

import { UsersModule } from './users.module'

/**
 * @description The CLI commands of the users, imported by the CLI only, so the served app never creates them.
 * `UsersModule` is imported again, the same instance, for `USERS_SERVICE`.
 */
@Module({})
export class UsersCommandsModule {

  @Method.Instance()
  public static forRoot (): DynamicModule {
    return {
      module: UsersCommandsModule,
      imports: [
        UsersModule.forRoot(),
      ],
      providers: [
        UserCreateCommand,
      ],
    }
  }

}
