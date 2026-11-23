import { Enum, ObjectValues } from '@ts-foundation/core/types'

export const DebugLevel = Object.freeze({
  Debug: 'debug',
  Info: 'info',
  Warn: 'warn',
  Error: 'error',
} as const satisfies Enum<string>)

export type DebugLevel = ObjectValues<typeof DebugLevel>
