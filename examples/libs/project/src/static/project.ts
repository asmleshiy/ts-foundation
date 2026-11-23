import { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify'
import { BOOTSTRAP_MANAGER, BootstrapManager } from '@packages/bootstrap'
import {
  CONF_MANAGER,
  CONF_SERVICE,
  ConfManager,
  ConfService,
} from '@packages/conf'
import { DEBUG_SERVICE, DebugService } from '@packages/debug'
import { Config } from '@ts-foundation/config'
import { ValidationFailure } from '@ts-foundation/core/exceptions'
import { TsFoundation } from '@ts-foundation/core/lifecycle'

import {
  PROJECT_CONFIG,
  PROJECT_FASTIFY_OPTIONS,
  PROJECT_HOST,
} from '../const/project.const'
import { ProjectModule } from '../modules/project.module'
import type { ProjectBootstrapArgs, ProjectConfig } from '../types/project.types'
import { configReportOf } from '../utils/config-report'
import { foundationLoggerOf } from '../utils/foundation-logger'

/**
 * @description Builds `ProjectModule` before checking the configs, so `ConfModule` has loaded `.env` into the
 * environment and a process with bad variables stops before Nest starts: it lists them all on stderr and exits with
 * code 1. `return503OnClosing` answers new requests with 503 from Nest's first shutdown step, before modules close
 * their connections. An app whose `Bootstrap.OnCreate` hooks fail is closed before the failure is thrown.
 */
const bootstrap = async ({ module }: ProjectBootstrapArgs): Promise<INestApplication> => {
  const project = ProjectModule.forRoot({ module })

  try {
    Config.check()
  }
  catch (e: unknown) {
    if (!(e instanceof ValidationFailure)) throw e

    process.stderr.write(`${ configReportOf({ issues: e.issues }) }\n`)
    process.exit(1)
  }

  const app = await NestFactory.create<NestFastifyApplication>(
    project,
    new FastifyAdapter(PROJECT_FASTIFY_OPTIONS),
    {
      bufferLogs: true,
      return503OnClosing: true,
    },
  )
  const debugService = app.get<DebugService>(DEBUG_SERVICE)

  TsFoundation.setLogger({ logger: foundationLoggerOf({ service: debugService }) })

  const settings = app
    .get<ConfService>(CONF_SERVICE)
    .get<ProjectConfig>(PROJECT_CONFIG)
  const { env, port, version } = settings
  const manager = app.get<BootstrapManager>(BOOTSTRAP_MANAGER)

  try {
    await manager.created({ app, settings })
  }
  catch (e: unknown) {
    app.flushLogs()
    await app.close()

    throw e
  }

  await app.listen(port, PROJECT_HOST)

  const { missings, state } = app
    .get<ConfManager>(CONF_MANAGER)
    .envInfo()

  debugService.info({
    args: { missings, state, version },
    message: `${ settings.project } (${ env }) listening on ${ await app.getUrl() }`,
    sender: 'Project',
  })

  await manager.running({ app, settings })

  return app
}

export interface Project {
  bootstrap: (args: ProjectBootstrapArgs) => Promise<INestApplication>
}

export const Project: Readonly<Project> = Object.freeze({ bootstrap })
