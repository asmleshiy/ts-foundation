import { Module } from '@nestjs/common'
import { AuthModule } from '@packages/auth'
import { ApiKeyStrategyProvider } from '@packages/auth/api-key'

import { AuthClientModule } from '../auth-client'

@Module({
  imports: [
    AuthModule.forRoot({
      imports: [
        AuthClientModule.forRoot(),
      ],
      strategy: ApiKeyStrategyProvider,
    }),
  ],
})
export class AppModule {}
