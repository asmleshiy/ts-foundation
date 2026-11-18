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
 * @description `logger` replaces the registered logger, `logger: undefined` removes it; `stores` replaces the
 * stores it names.
 */
export type TsFoundationSetupArgs = {
  logger?: Logger | undefined
  stores?: TsFoundationStores
}
