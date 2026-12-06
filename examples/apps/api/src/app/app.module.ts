import { Module } from '@nestjs/common'
import { AuthModule } from '@packages/auth'
import { ApiKeyStrategyProvider } from '@packages/auth/api-key'
import { SessionStrategyProvider } from '@packages/auth/session'

import { AuthClientModule } from '../auth-client'

@Module({
  imports: [
    AuthModule.forRoot({
      imports: [
        AuthClientModule.forRoot(),
      ],
      strategies: [
        ApiKeyStrategyProvider,
        SessionStrategyProvider,
      ],
    }),
  ],
})
export class AppModule {}
