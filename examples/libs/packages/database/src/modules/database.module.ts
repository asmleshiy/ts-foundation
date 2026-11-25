import type { DynamicModule } from '@nestjs/common'
import { ExistingProvider, Module } from '@nestjs/common'
import { ConfModule } from '@packages/conf'
import { Method } from '@ts-foundation/core/decorators'

import { databaseConfig } from '../configs/database.config'
import { DATABASE_SERVICE } from '../const/database.const'
import type { DatabaseService } from '../interfaces/database.interfaces'
import { DatabaseProvider } from '../providers/database.provider'

/**
 * @description `forRoot()` opens the app's pool and gives every module `DATABASE_SERVICE`; each app has a database of
 * its own, so there is no `forFeature`.
 */
@Module({})
export class DatabaseModule {

  @Method.Instance()
  public static forRoot (): DynamicModule {
    return {
      module: DatabaseModule,
      global: true,
      imports: [
        ConfModule.forFeature({ configs: [databaseConfig] }),
      ],
      providers: [
        DatabaseProvider,

        // Services
        {
          provide: DATABASE_SERVICE,
          useExisting: DatabaseProvider,
        } satisfies ExistingProvider<DatabaseService>,
      ],
      exports: [
        DATABASE_SERVICE,
      ],
    }
  }

}
