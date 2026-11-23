import type { DynamicModule, ValueProvider } from '@nestjs/common'
import { Module } from '@nestjs/common'
import { DiscoveryModule } from '@nestjs/core'
import { Method } from '@ts-foundation/core/decorators'

import { DOCS_OPTIONS } from '../const/docs.const'
import { DocsProvider } from '../providers/docs.provider'
import { DocsResponseProvider } from '../routes/internal/docs-response.provider'
import { DocsController } from '../routes/internal/docs.controller'
import type { DocsForRootArgs } from '../types/docs.types'

/**
 * @description The app's API docs at `/docs`, outside production; `args` add the app's envelope and shared responses.
 */
@Module({})
export class DocsModule {

  @Method.Instance()
  public static forRoot (args?: DocsForRootArgs): DynamicModule {
    return {
      module: DocsModule,
      imports: [
        DiscoveryModule,
      ],
      controllers: [
        DocsController,
      ],
      providers: [
        DocsProvider,
        DocsResponseProvider,
        {
          provide: DOCS_OPTIONS,
          useValue: args || {},
        } satisfies ValueProvider<DocsForRootArgs>,
      ],
    }
  }

}
