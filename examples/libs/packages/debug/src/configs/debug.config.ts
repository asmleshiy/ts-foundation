import { ConfRegister } from '@packages/conf'
import { Field } from '@ts-foundation/schema'

import { DEBUG_CONFIG } from '../const/debug.const'
import { DebugLevel } from '../enums/debug-level.enum'
import { DebugConfig } from '../types/debug.types'

class DebugEnvConfig implements DebugConfig {

  @Field.Enum({
    alias: 'DEBUG_LOG_LEVEL',
    description: 'The lowest level written, info when left out',
    of: DebugLevel,
    optional: true,
    default: DebugLevel.Info,
  })
  level?: DebugLevel

}

export const debugConfig = ConfRegister.fromClass({
  of: DebugEnvConfig,
  token: DEBUG_CONFIG,
})
