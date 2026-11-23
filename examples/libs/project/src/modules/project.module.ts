import type { DynamicModule } from '@nestjs/common'
import { Module, OnApplicationShutdown } from '@nestjs/common'
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core'
import { BootstrapModule } from '@packages/bootstrap'
import { ConfModule } from '@packages/conf'
import { DebugModule } from '@packages/debug'
import { HealthModule } from '@packages/health'
import { Method } from '@ts-foundation/core/decorators'
import { TsFoundation } from '@ts-foundation/core/lifecycle'

import { projectConfig } from '../configs/project.config'
import { ExceptionsFilter } from '../filters/exceptions.filter'
import { ResponseInterceptor } from '../interceptors/response.interceptor'
import { ProjectProvider } from '../providers/project.provider'
import type { ProjectBootstrapArgs } from '../types/project.types'

/**
 * @description Disposes the library's state on shutdown, after every module has closed its connections.
 */
@Module({})
export class ProjectModule implements OnApplicationShutdown {

  @Method.Instance()
  public static forRoot ({ module }: ProjectBootstrapArgs): DynamicModule {
    return {
      module: ProjectModule,
      imports: [
        ConfModule.forRoot({ configs: [projectConfig] }),
        BootstrapModule.forRoot(),
        DebugModule.forRoot(),
        HealthModule.forRoot(),
        module,
      ],
      providers: [
        ProjectProvider,
        {
          provide: APP_FILTER,
          useClass: ExceptionsFilter,
        },
        {
          provide: APP_INTERCEPTOR,
          useClass: ResponseInterceptor,
        },
      ],
    }
  }

  async onApplicationShutdown (): Promise<void> {
    await TsFoundation.dispose()
  }

}
