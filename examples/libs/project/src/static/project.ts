import { INestApplication, INestApplicationContext } from '@nestjs/common'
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
import type { TsFoundationScope } from '@ts-foundation/core/lifecycle'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { Http } from '@ts-foundation/core/operators'
import { CommandFactory } from 'nest-commander'

import {
  PROJECT_CONFIG,
  PROJECT_FASTIFY_OPTIONS,
  PROJECT_HOST,
  PROJECT_TELEMETRY_CONFIG,
} from '../const/project.const'
import { ProjectCliModule } from '../modules/project-cli.module'
import { ProjectModule } from '../modules/project.module'
import type {
  ProjectBootstrapArgs,
  ProjectConfig,
  ProjectTelemetryConfig,
} from '../types/project.types'
import { reportCliFailure } from '../utils/cli-failure'
import { configReportOf } from '../utils/config-report'
import { foundationLoggerOf } from '../utils/foundation-logger'

import { ProjectTelemetry } from './project-telemetry'

type CreatedArgs<T extends INestApplicationContext> = {
  app: T
  scopes: readonly TsFoundationScope[]
}

type CreatedApp<T extends INestApplicationContext> = {
  app: T
  debugService: DebugService
  manager: BootstrapManager
  settings: ProjectConfig
}

/**
 * @description Checks every registered config once `ConfModule` has loaded `.env` into the environment, so a process
 * with bad variables stops before Nest starts: it lists them all on stderr and exits with code 1.
 */
const checkConfigs = (): void => {
  try {
    Config.check()
  }
  catch (e: unknown) {
    if (!(e instanceof ValidationFailure)) throw e

    process.stderr.write(`${ configReportOf({ issues: e.issues }) }\n`)
    process.exit(1)
  }
}

/**
 * @description Hands the library's logs to the app's debug service, has `Method.TryCatch` turn an HTTP client's errors
 * into the library's HTTP failures, starts the telemetry when an OTLP endpoint is set, each for the global scope and
 * every scope in `scopes`, and runs the app's `Bootstrap.OnCreate` hooks; an app whose hooks fail is closed before the
 * failure is thrown.
 */
const created = async <T extends INestApplicationContext> ({
  app,
  scopes,
}: CreatedArgs<T>): Promise<CreatedApp<T> | never> => {
  const debugService = app.get<DebugService>(DEBUG_SERVICE)

  TsFoundation
    .scopes(scopes)
    .setLogger({ logger: foundationLoggerOf({ service: debugService }) })
    .setTransformers({ transformers: [Http.issueOf] })

  const confService = app.get<ConfService>(CONF_SERVICE)
  const settings = confService.get<ProjectConfig>(PROJECT_CONFIG)
  const telemetry = confService.get<ProjectTelemetryConfig>(PROJECT_TELEMETRY_CONFIG)

  ProjectTelemetry.start({ scopes, settings, telemetry })

  const manager = app.get<BootstrapManager>(BOOTSTRAP_MANAGER)

  try {
    await manager.created({ app, settings })
  }
  catch (e: unknown) {
    app.flushLogs()
    await app.close()

    throw e
  }

  return {
    app,
    debugService,
    manager,
    settings,
  }
}

/**
 * @description Builds `ProjectModule` around the app's module, checks the configs and runs the create hooks.
 */
const create = async ({
  module,
  scopes = [],
}: ProjectBootstrapArgs): Promise<CreatedApp<NestFastifyApplication> | never> => {
  const project = ProjectModule.forRoot({ module })

  checkConfigs()

  const app = await NestFactory.create<NestFastifyApplication>(
    project,
    new FastifyAdapter(PROJECT_FASTIFY_OPTIONS),
    {
      bufferLogs: true,
      return503OnClosing: true,
    },
  )

  return created({ app, scopes })
}

/**
 * @description Starts the app: `create`, then it listens. `return503OnClosing` answers new requests with 503 from
 * Nest's first shutdown step, before modules close their connections. The library's logger, transformers and
 * telemetry are set for the global scope and every scope in `scopes`, the scopes of the app's modules.
 */
const bootstrap = async ({ module, scopes }: ProjectBootstrapArgs): Promise<INestApplication | never> => {
  const {
    app,
    debugService,
    manager,
    settings,
  } = await create({ module, scopes })
  const { env, port, version } = settings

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

/**
 * @description nest-commander's handler of a failed command, which by default writes it to stderr and leaves the exit
 * code at 0: the failure goes on to `cli`, which reports it.
 */
const rethrow = (error: Error): never => {
  throw error
}

/**
 * @description Runs the app's CLI: `ProjectCliModule` around `module`, which holds the commands, created without the
 * HTTP server, the configs checked and the create hooks run as for the served app, then the command the arguments
 * name. A command that fails is reported through the debug service and sets the exit code to 1; the context is closed
 * after, whether the command resolves or fails. `scopes` as for `bootstrap`.
 */
const cli = async ({ module, scopes = [] }: ProjectBootstrapArgs): Promise<void | never> => {
  const project = ProjectCliModule.forRoot({ module })

  checkConfigs()

  const app = await CommandFactory.createWithoutRunning(project, {
    bufferLogs: true,
    serviceErrorHandler: rethrow,
  })
  const { debugService } = await created({ app, scopes })

  try {
    await CommandFactory.runApplication(app)
  }
  catch (e: unknown) {
    reportCliFailure({
      command: process.argv[2],
      error: e,
      service: debugService,
    })
  }
  finally {
    await app.close()
  }
}

export interface Project {
  bootstrap: (args: ProjectBootstrapArgs) => Promise<INestApplication>
  cli: (args: ProjectBootstrapArgs) => Promise<void>
}

export const Project: Readonly<Project> = Object.freeze({
  bootstrap,
  cli,
})
