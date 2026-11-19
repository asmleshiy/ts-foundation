import {
  BusStore,
  CacheStore,
  LockStore,
  QueueStore,
  RateStore,
} from '../../stores'

/**
 * @description The default stores decorators use for `shared` state; a store named as `undefined` is removed.
 */
export type TsFoundationStores = {
  bus?: BusStore | undefined
  cache?: CacheStore | undefined
  lock?: LockStore | undefined
  queue?: QueueStore | undefined
  rate?: RateStore | undefined
}

export type LogLevel = 'debug' | 'error' | 'info' | 'warn'

/**
 * @description One log record; its fields mirror a `Failure`, with `cause` holding the error behind it.
 */
export type LogArgs = {
  args?: object | undefined
  cause?: unknown
  code?: string | undefined
  level: LogLevel
  message: string
  method: string
  name: string
  scope: string
  sender: string
  stack?: string | undefined
}

/**
 * @description The logger decorators report to; formatting and transport are its own concern.
 */
export interface Logger {
  log (args: LogArgs): void
}

/**
 * @description `logger` is the logger to report to; `null` reports nothing; `undefined` uses the parent scope's,
 * the console for the global scope.
 */
export type TsFoundationLoggerArgs = {
  logger: Logger | null | undefined
}

export type TsFoundationScopeArgs = {
  name: string
}
