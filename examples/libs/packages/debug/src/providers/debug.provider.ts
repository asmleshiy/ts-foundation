import { Inject, Injectable, OnApplicationShutdown } from '@nestjs/common'
import type { BootstrapHookArgs, BootstrapProject } from '@packages/bootstrap'
import { Bootstrap } from '@packages/bootstrap'
import type { ConfService } from '@packages/conf'
import { CONF_SERVICE } from '@packages/conf'
import { Logger, pino } from 'pino'

import { DEBUG_CONFIG, DEBUG_HOOK_PRIORITY } from '../const/debug.const'
import { DebugLevel } from '../enums/debug-level.enum'
import { DebugService } from '../interfaces/debug.interfaces'
import { DebugConfig, DebugEntry } from '../types/debug.types'
import { pinoOptionsOf } from '../utils/pino-options'

import { DebugNestLoggerProvider } from './debug-nest-logger.provider'

type WriteArgs = {
  entry: DebugEntry
  level: DebugLevel
}

/**
 * @description Writes to a plain pino on stdout until its `Bootstrap.OnCreate` hook knows the process; the stack is
 * left out in production.
 */
@Injectable()
export class DebugProvider implements DebugService, OnApplicationShutdown {

  private logger: Logger = pino({ messageKey: 'message' })

  private project?: BootstrapProject

  constructor (
    @Inject(CONF_SERVICE)
    private readonly confService: ConfService,
  ) {}

  private get config (): DebugConfig {
    return this.confService.get<DebugConfig>(DEBUG_CONFIG)
  }

  @Bootstrap.OnCreate({ priority: DEBUG_HOOK_PRIORITY })
  onCreated ({ app, project }: BootstrapHookArgs): void {
    const { level } = this.config

    this.logger = pino(pinoOptionsOf({ level, project }))
    this.project = project

    app.useLogger(new DebugNestLoggerProvider({ service: this }))
    app.flushLogs()
  }

  debug (entry: DebugEntry): void {
    this.write({
      entry,
      level: DebugLevel.Debug,
    })
  }

  error (entry: DebugEntry): void {
    this.write({
      entry,
      level: DebugLevel.Error,
    })
  }

  info (entry: DebugEntry): void {
    this.write({
      entry,
      level: DebugLevel.Info,
    })
  }

  warn (entry: DebugEntry): void {
    this.write({
      entry,
      level: DebugLevel.Warn,
    })
  }

  onApplicationShutdown (): void {
    this.logger.flush()
  }

  private write ({ entry, level }: WriteArgs): void {
    const { args, code, message, method, sender, span_id, stack, trace_id } = entry
    const { is_production } = this.project || {}

    this.logger[level]({
      sender,
      method,
      code,
      message,
      args,
      stack: is_production ? undefined : stack,
      span_id,
      trace_id,
    })
  }

}
