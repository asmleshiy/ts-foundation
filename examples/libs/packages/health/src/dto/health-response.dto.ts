import { Field } from '@ts-foundation/schema'

import { HealthStatus } from '../enums/health-status.enum'
import type { Health } from '../types/health.types'

export class HealthResponseDto implements Health {

  @Field.Enum({
    description: 'Whether the app is up',
    of: HealthStatus,
  })
  status: HealthStatus

}
