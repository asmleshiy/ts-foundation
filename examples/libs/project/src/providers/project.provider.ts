import helmet from '@fastify/helmet'
import { INestApplication, Injectable, VersioningType } from '@nestjs/common'
import type { BootstrapHookArgs } from '@packages/bootstrap'
import { Bootstrap } from '@packages/bootstrap'
import { FastifyInstance } from 'fastify'

import { PROJECT_VERSION_HEADER } from '../const/project.const'

/**
 * @description Sets up the served app: shutdown hooks, header versioning, the security headers of `helmet`, and a 204
 * for `/favicon.ico`, which browsers ask for on any page of the app, so it never reaches the router as a 404.
 */
@Injectable()
export class ProjectProvider {

  @Bootstrap.OnCreate()
  async onCreated ({ app }: BootstrapHookArgs<INestApplication>): Promise<void> {
    app.enableShutdownHooks()
    app.enableVersioning({
      header: PROJECT_VERSION_HEADER,
      type: VersioningType.HEADER,
    })

    const fastify: FastifyInstance = app
      .getHttpAdapter()
      .getInstance()

    await fastify.register(helmet)

    fastify.get('/favicon.ico', async (_request, reply) => reply
      .code(204)
      .send())
  }

}
