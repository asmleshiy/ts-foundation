import type { DynamicModule } from '@nestjs/common'
import { Module } from '@nestjs/common'
import { Method } from '@ts-foundation/core/decorators'

import { HealthController } from '../routes/internal/health.controller'

@Module({})
export class HealthModule {

  @Method.Instance()
  public static forRoot (): DynamicModule {
    return {
      module: HealthModule,
      controllers: [
        HealthController,
      ],
    }
  }

}
