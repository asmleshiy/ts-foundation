import { LoggerService } from '@nestjs/common'

import type { DebugService } from '../interfaces/debug.interfaces'
import { debugEntryOf } from '../utils/debug-entry'

type NestLevel = keyof DebugService

type DebugNestLoggerProviderArgs = {
  service: DebugService
}

type WriteArgs = {
  level: NestLevel
  message: unknown
  params: unknown[]
}

const NEST_SENDER = 'Nest'

/**
 * @description Nest's logger on `DebugService`: every form of a `Logger` call, `(message, fields)`, `(record)`,
 * `(error, fields?)` and Nest's own, becomes one record (`debugEntryOf`), Nest's context its `sender`, `'Nest'` when
 * there is none.
 */
export class DebugNestLoggerProvider implements LoggerService {

  private readonly service: DebugService

  constructor ({ service }: DebugNestLoggerProviderArgs) {
    this.service = service
  }

  debug (message: unknown, ...params: unknown[]): void {
    this.write({
      level: 'debug',
      message,
      params,
    })
  }

  error (message: unknown, ...params: unknown[]): void {
    this.write({
      level: 'error',
      message,
      params,
    })
  }

  fatal (message: unknown, ...params: unknown[]): void {
    this.write({
      level: 'error',
      message,
      params,
    })
  }

  log (message: unknown, ...params: unknown[]): void {
    this.write({
      level: 'info',
      message,
      params,
    })
  }

  verbose (message: unknown, ...params: unknown[]): void {
    this.write({
      level: 'debug',
      message,
      params,
    })
  }

  warn (message: unknown, ...params: unknown[]): void {
    this.write({
      level: 'warn',
      message,
      params,
    })
  }

  private write ({ level, message, params }: WriteArgs): void {
    this.service[level](debugEntryOf({
      head: message,
      params,
      sender: NEST_SENDER,
    }))
  }

}
