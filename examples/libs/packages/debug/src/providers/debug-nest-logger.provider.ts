import { LoggerService } from '@nestjs/common'

import type { DebugService } from '../interfaces/debug.interfaces'
import { DebugEntry } from '../types/debug.types'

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

const STACK = /\n\s+at /

const isStack = (param: unknown): param is string => typeof param === 'string' && STACK.test(param)

const isContext = (param: unknown): param is string => typeof param === 'string' && !isStack(param)

const isRecord = (message: unknown): message is Partial<DebugEntry> => typeof message === 'object' && message !== null

/**
 * @description Nest's logger on `DebugService`: Nest's last string argument is the sender, a stack among them is
 * kept, and a message given as an object keeps its fields.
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
    const context = [...params]
      .reverse()
      .find(isContext)
    const fields = isRecord(message) ? message : {}

    this.service[level]({
      ...fields,
      message: isRecord(message) ? String(message.message ?? '') : String(message),
      sender: context ?? NEST_SENDER,
      stack: params.find(isStack),
    })
  }

}
