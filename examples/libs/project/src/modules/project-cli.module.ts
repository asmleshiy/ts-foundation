import type { DynamicModule } from '@nestjs/common'
import { BeforeApplicationShutdown, Module } from '@nestjs/common'
import { BootstrapModule } from '@packages/bootstrap'
import { ConfModule } from '@packages/conf'
import { DatabaseModule } from '@packages/database'
import { DebugModule } from '@packages/debug'
import { RedisModule } from '@packages/redis'
import { Method } from '@ts-foundation/core/decorators'
import { TsFoundation } from '@ts-foundation/core/lifecycle'

import { projectTelemetryConfig } from '../configs/project-telemetry.config'
import { projectConfig } from '../configs/project.config'
import { ProjectStoresProvider } from '../providers/project-stores.provider'
import { ProjectTelemetry } from '../static/project-telemetry'
import type { ProjectBootstrapArgs } from '../types/project.types'
import { toDatabaseFailure } from '../utils/database-failure'

/**
 * @description The root of the app's CLI: what `ProjectModule` sets up but the HTTP server (docs, health, the filter,
 * interceptor and pipe, versioning), around the module holding the commands; the library is disposed before the
 * connections close, and the telemetry stopped after, as for the served app.
 */
@Module({})
export class ProjectCliModule implements BeforeApplicationShutdown {

  @Method.Instance()
  public static forRoot ({ module }: ProjectBootstrapArgs): DynamicModule {
    return {
      module: ProjectCliModule,
      imports: [
        ConfModule.forRoot({ configs: [projectConfig, projectTelemetryConfig] }),
        BootstrapModule.forRoot(),
        DatabaseModule.forRoot({ failure: toDatabaseFailure }),
        DebugModule.forRoot(),
        RedisModule.forRoot(),
        module,
      ],
      providers: [
        ProjectStoresProvider,
      ],
    }
  }

  async beforeApplicationShutdown (): Promise<void> {
    await TsFoundation.dispose()
    await ProjectTelemetry.shutdown()
  }

}
