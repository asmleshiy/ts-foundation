import { Controller, Get } from '@nestjs/common'

import type { Health } from '../../types/health.types'

@Controller('health')
export class HealthController {

  @Get()
  check (): Health {
    return { status: 'ok' }
  }

}
