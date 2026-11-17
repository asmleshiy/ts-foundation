import { Logger } from './types'

export const LOGGER: unique symbol = Symbol.for('@ts-foundation/core/logger')

type Holder = {
  [LOGGER]?: Logger | undefined
}

export const registerLogger = (logger: Logger | undefined): void => {
  (globalThis as Holder)[LOGGER] = logger
}

/**
 * @description The registered logger, read at call time; `undefined` when none is set.
 */
export const loggerOf = (): Logger | undefined => (globalThis as Holder)[LOGGER]
