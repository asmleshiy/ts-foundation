import helmet from '@fastify/helmet'
import { Injectable, VersioningType } from '@nestjs/common'
import type { BootstrapHookArgs } from '@packages/bootstrap'
import { Bootstrap } from '@packages/bootstrap'
import { FastifyInstance } from 'fastify'

import { PROJECT_VERSION_HEADER } from '../const/project.const'

@Injectable()
export class ProjectProvider {

  @Bootstrap.OnCreate()
  async onCreated ({ app }: BootstrapHookArgs): Promise<void> {
    app.enableShutdownHooks()
    app.enableVersioning({
      header: PROJECT_VERSION_HEADER,
      type: VersioningType.HEADER,
    })

    const fastify: FastifyInstance = app
      .getHttpAdapter()
      .getInstance()

    await fastify.register(helmet)
  }

}
