import { Module } from '@nestjs/common'
import { AuthModule } from '@packages/auth'
import { ApiKeyStrategyProvider } from '@packages/auth/api-key'

import { ApiKeysModule } from '../api-keys'

@Module({
  imports: [
    AuthModule.forRoot({
      imports: [
        ApiKeysModule.forRoot(),
      ],
      strategy: ApiKeyStrategyProvider,
    }),
  ],
})
export class AppModule {}
