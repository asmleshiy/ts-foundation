import { Module } from '@nestjs/common'

import { ApiKeysCommandsModule } from '../api-keys'
import { AppModule } from '../app/app.module'
import { UsersCommandsModule } from '../users'

/**
 * @description The root of the app's CLI: the app's own modules, and the commands each feature keeps in its
 * `*CommandsModule`, which only the CLI imports.
 */
@Module({
  imports: [
    AppModule,
    ApiKeysCommandsModule.forRoot(),
    UsersCommandsModule.forRoot(),
  ],
})
export class CommandsModule {}
