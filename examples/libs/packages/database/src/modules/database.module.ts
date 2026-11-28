import type { DynamicModule, ValueProvider } from '@nestjs/common'
import { ExistingProvider, Module } from '@nestjs/common'
import { ConfModule } from '@packages/conf'
import { Method } from '@ts-foundation/core/decorators'

import { databaseConfig } from '../configs/database.config'
import { DATABASE_OPTIONS, DATABASE_SERVICE } from '../const/database.const'
import type { DatabaseService } from '../interfaces/database.interfaces'
import { DatabaseProvider } from '../providers/database.provider'
import type { DatabaseForRootArgs } from '../types/database.types'

/**
 * @description `forRoot()` opens the app's pool and gives every module `DATABASE_SERVICE`; each app has a database of
 * its own, so there is no `forFeature`. `failure` maps what a query run through `query` or a `DatabaseRepository`
 * throws.
 */
@Module({})
export class DatabaseModule {

  @Method.Instance()
  public static forRoot (args?: DatabaseForRootArgs): DynamicModule {
    return {
      module: DatabaseModule,
      global: true,
      imports: [
        ConfModule.forFeature({ configs: [databaseConfig] }),
      ],
      providers: [
        DatabaseProvider,
        {
          provide: DATABASE_OPTIONS,
          useValue: args || {},
        } satisfies ValueProvider<DatabaseForRootArgs>,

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
