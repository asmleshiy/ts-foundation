import type { DynamicModule } from '@nestjs/common'
import { BeforeApplicationShutdown, Module } from '@nestjs/common'
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core'
import { BootstrapModule } from '@packages/bootstrap'
import { ConfModule } from '@packages/conf'
import { DatabaseModule } from '@packages/database'
import { DebugModule } from '@packages/debug'
import { DocsModule } from '@packages/docs'
import { HealthModule } from '@packages/health'
import { RedisModule } from '@packages/redis'
import { Method } from '@ts-foundation/core/decorators'
import { TsFoundation } from '@ts-foundation/core/lifecycle'

import { projectTelemetryConfig } from '../configs/project-telemetry.config'
import { projectConfig } from '../configs/project.config'
import { API_ERROR, API_ERROR_RESPONSES } from '../const/docs.const'
import { PROJECT_VERSION_HEADER } from '../const/project.const'
import { ExceptionsFilter } from '../filters/exceptions.filter'
import { ResponseInterceptor } from '../interceptors/response.interceptor'
import { SchemaPipe } from '../pipes/schema.pipe'
import { ProjectStoresProvider } from '../providers/project-stores.provider'
import { ProjectProvider } from '../providers/project.provider'
import { ProjectTelemetry } from '../static/project-telemetry'
import type { ProjectBootstrapArgs } from '../types/project.types'
import { apiEnvelopeOf } from '../utils/api-envelope'
import { toDatabaseFailure } from '../utils/database-failure'

/**
 * @description Disposes the library's state on shutdown, before any module closes its connections in
 * `onApplicationShutdown`, so what it settles can still reach the stores; then flushes and stops the telemetry.
 */
@Module({})
export class ProjectModule implements BeforeApplicationShutdown {

  @Method.Instance()
  public static forRoot ({ module }: ProjectBootstrapArgs): DynamicModule {
    return {
      module: ProjectModule,
      imports: [
        ConfModule.forRoot({ configs: [projectConfig, projectTelemetryConfig] }),
        BootstrapModule.forRoot(),
        DatabaseModule.forRoot({ failure: toDatabaseFailure }),
        DebugModule.forRoot(),
        DocsModule.forRoot({
          envelope: apiEnvelopeOf,
          error: API_ERROR,
          responses: API_ERROR_RESPONSES,
          version_header: PROJECT_VERSION_HEADER,
        }),
        HealthModule.forRoot(),
        RedisModule.forRoot(),
        module,
      ],
      providers: [
        ProjectProvider,
        ProjectStoresProvider,
        {
          provide: APP_FILTER,
          useClass: ExceptionsFilter,
        },
        {
          provide: APP_INTERCEPTOR,
          useClass: ResponseInterceptor,
        },
        {
          provide: APP_PIPE,
          useClass: SchemaPipe,
        },
      ],
    }
  }

  async beforeApplicationShutdown (): Promise<void> {
    await TsFoundation.dispose()
    await ProjectTelemetry.shutdown()
  }

}
