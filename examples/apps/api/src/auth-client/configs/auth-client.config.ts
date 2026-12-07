import type { HttpModuleOptions } from '@nestjs/axios'
import { ConfRegister } from '@packages/conf'
import { Field } from '@ts-foundation/schema'

import { AUTH_CLIENT_CONFIG } from '../const/auth-client.const'
import type { AuthClientConfig } from '../types/auth-client.types'

class AuthClientEnvConfig implements AuthClientConfig {

  @Field.Url({
    alias: 'AUTH_CLIENT_URL',
    description: 'The auth app, which verifies the API keys this app is called with',
    example: 'http://localhost:3001',
  })
  url: string

}

export const authClientConfig = ConfRegister.fromClass({
  of: AuthClientEnvConfig,
  token: AUTH_CLIENT_CONFIG,
})

/**
 * @description The HTTP client of `auth`: its base URL. The deadline is the provider's `Method.Timeout`.
 */
export const authClientHttpConfigOf = ({ url }: AuthClientConfig): HttpModuleOptions => ({ baseURL: url })
