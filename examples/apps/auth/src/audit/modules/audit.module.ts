import type { DynamicModule } from '@nestjs/common'
import { Module } from '@nestjs/common'
import { Method } from '@ts-foundation/core/decorators'

import { AuditProvider } from '../providers/audit.provider'

/**
 * @description The audit log of the app: listens to `users:created` and `sessions:signed-in` in the `audit` group.
 */
@Module({})
export class AuditModule {

  @Method.Instance()
  public static forRoot (): DynamicModule {
    return {
      module: AuditModule,
      providers: [
        AuditProvider,
      ],
    }
  }

}
