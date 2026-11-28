import { Module } from '@nestjs/common'

import { ApiKeysModule } from '../api-keys'
import { AppModule } from '../app/app.module'

import { KeyCreateCommand } from './key-create.command'

/**
 * @description The commands of the app's CLI, on the app's own modules; `ApiKeysModule` is imported again, the same
 * instance, so its `API_KEYS_SERVICE` reaches the commands.
 */
@Module({
  imports: [
    AppModule,
    ApiKeysModule.forRoot(),
  ],
  providers: [
    KeyCreateCommand,
  ],
})
export class CommandsModule {}
