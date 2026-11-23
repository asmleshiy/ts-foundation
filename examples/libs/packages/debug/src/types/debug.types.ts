import { LogArgs } from '@ts-foundation/core/lifecycle'
import { Combine } from '@ts-foundation/core/types'

import { DebugLevel } from '../enums/debug-level.enum'

/**
 * @description One record, a report of the library without its level: who wrote it (`sender`) and what happened
 * (`message`), the rest optional.
 */
export type DebugEntry = Combine<
  & Pick<
    LogArgs,
    | 'message'
    | 'sender'
  >
  & Partial<
    Omit<
      LogArgs,
      | 'level'
      | 'message'
      | 'sender'
    >
  >
>

export type DebugConfig = {
  level?: DebugLevel
}
