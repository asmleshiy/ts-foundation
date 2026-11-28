import { Controller, Get } from '@nestjs/common'
import { Docs } from '@packages/docs'

import { HealthResponseDto } from '../../dto/health-response.dto'
import { HealthStatus } from '../../enums/health-status.enum'

@Controller('health')
export class HealthController {

  @Docs.Route({
    response: HealthResponseDto,
    summary: 'Whether the app is up',
  })
  @Get()
  check (): HealthResponseDto {
    return Object.assign(new HealthResponseDto(), { status: HealthStatus.Ok })
  }

}
