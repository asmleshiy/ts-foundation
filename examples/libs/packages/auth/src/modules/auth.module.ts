import type { ClassProvider, DynamicModule, ExistingProvider } from '@nestjs/common'
import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { Method } from '@ts-foundation/core/decorators'

import { AUTH_STRATEGY } from '../const/auth.const'
import { AuthGuard } from '../guards/auth.guard'
import type { AuthStrategy } from '../interfaces/auth.interfaces'
import type { AuthForRootArgs } from '../types/auth.types'

/**
 * @description `forRoot()` sets the global guard checking `Auth.Role` and the strategy proving who calls; both stay
 * inside the module, a route reaching its caller through `Auth.Caller()`.
 */
@Module({})
export class AuthModule {

  @Method.Instance()
  public static forRoot ({ imports, strategy }: AuthForRootArgs): DynamicModule {
    return {
      module: AuthModule,
      global: true,
      imports: imports ?? [],
      providers: [
        strategy,
        {
          provide: APP_GUARD,
          useClass: AuthGuard,
        } satisfies ClassProvider<AuthGuard>,

        // Services
        {
          provide: AUTH_STRATEGY,
          useExisting: strategy,
        } satisfies ExistingProvider<AuthStrategy>,
      ],
    }
  }

}
