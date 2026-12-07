import { SERVER_ISSUES_LOGGING } from '@examples/project'
import { Injectable } from '@nestjs/common'
import type { AuthPrincipal } from '@packages/auth'
import type { ApiKeyVerifyArgs, ApiKeyVerifyService } from '@packages/auth/api-key'
import { apiKeyHashOf } from '@packages/auth/api-key'
import { Method } from '@ts-foundation/core/decorators'
import { HttpStatus, UpstreamFailure } from '@ts-foundation/core/exceptions'

import { AUTH_CLIENT_CALLER_SHARED } from '../const/auth-client.const'
import type { AuthClientLookup } from '../types/auth-client.types'

import { AuthClientProvider } from './auth-client.provider'

/**
 * @description The key strategy's verify service: asks `auth` for the caller of a key and caches the answer for 30
 * seconds in this app's namespace, unknown keys too, so a key `auth` revokes still works here until its entry
 * expires.
 */
@Injectable()
export class AuthClientVerifyProvider implements ApiKeyVerifyService {

  constructor (
    private readonly provider: AuthClientProvider,
  ) {}

  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: ({ ip }: ApiKeyVerifyArgs) => ({ ip }),
    },
  })
  async verify (args: ApiKeyVerifyArgs): Promise<AuthPrincipal | undefined | never> {
    const { caller } = await this.lookup(args)

    return caller
  }

  /**
   * @description The answer of `auth` for a key, cached by the key's hash; a failure is not cached.
   */
  @Method.HashTable({
    by: ({ key }: ApiKeyVerifyArgs) => apiKeyHashOf(key),
    shared: AUTH_CLIENT_CALLER_SHARED,
    ttl_ms: 30_000,
  })
  private async lookup ({ ip, key }: ApiKeyVerifyArgs): Promise<AuthClientLookup | never> {
    try {
      const caller = await this.provider.me({
        credential: { key },
        ip,

        // a signal for Timeout to replace with one aborting at its deadline, so the request stops with it
        signal: new AbortController().signal,
      })

      return { caller }
    }
    catch (e: unknown) {
      // an unknown or revoked key is an answer, returned rather than thrown so HashTable caches it too
      if (e instanceof UpstreamFailure && e.args?.status === HttpStatus.Unauthorized) return {}

      throw e
    }
  }

}
