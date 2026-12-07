import { Module } from '@nestjs/common'
import { AuthModule } from '@packages/auth'
import { ApiKeyStrategyProvider } from '@packages/auth/api-key'
import { SessionStrategyProvider } from '@packages/auth/session'

import { ApiKeysModule } from '../api-keys'
import { AuditModule } from '../audit'
import { SessionsModule } from '../sessions'
import { UsersModule } from '../users'

@Module({
  imports: [
    AuthModule.forRoot({
      imports: [
        ApiKeysModule.forRoot(),
        SessionsModule.forRoot(),
      ],
      strategies: [
        ApiKeyStrategyProvider,
        SessionStrategyProvider,
      ],
    }),
    UsersModule.forRoot(),
    AuditModule.forRoot(),
  ],
})
export class AppModule {}
