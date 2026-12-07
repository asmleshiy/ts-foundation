import { SERVER_ISSUES_LOGGING } from '@examples/project'
import { Injectable } from '@nestjs/common'
import type { AuthPrincipal } from '@packages/auth'
import { tokenHashOf } from '@packages/auth'
import type { SessionVerifyArgs, SessionVerifyService } from '@packages/auth/session'
import { Method } from '@ts-foundation/core/decorators'
import { HttpStatus, UpstreamFailure } from '@ts-foundation/core/exceptions'

import { AUTH_CLIENT_SESSION_SHARED } from '../const/auth-client.const'
import type { AuthClientLookup } from '../types/auth-client.types'

import { AuthClientProvider } from './auth-client.provider'

/**
 * @description The session strategy's verify service: asks `auth` for the user of an access token and caches the
 * answer for 30 seconds in this app's namespace, unknown tokens too, so a session `auth` ends still works here until
 * its entry expires.
 */
@Injectable()
export class AuthClientSessionVerifyProvider implements SessionVerifyService {

  constructor (
    private readonly provider: AuthClientProvider,
  ) {}

  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: ({ ip }: SessionVerifyArgs) => ({ ip }),
    },
  })
  async verify (args: SessionVerifyArgs): Promise<AuthPrincipal | undefined | never> {
    const { caller } = await this.lookup(args)

    return caller
  }

  /**
   * @description The answer of `auth` for an access token, cached by the token's hash; a failure is not cached.
   */
  @Method.HashTable({
    by: ({ token }: SessionVerifyArgs) => tokenHashOf(token),
    shared: AUTH_CLIENT_SESSION_SHARED,
    ttl_ms: 30_000,
  })
  private async lookup ({ ip, token }: SessionVerifyArgs): Promise<AuthClientLookup | never> {
    try {
      const caller = await this.provider.me({
        credential: { token },
        ip,

        // a signal for Timeout to replace with one aborting at its deadline, so the request stops with it
        signal: new AbortController().signal,
      })

      return { caller }
    }
    catch (e: unknown) {
      // an unknown, expired or revoked token is an answer, returned rather than thrown so HashTable caches it too
      if (e instanceof UpstreamFailure && e.args?.status === HttpStatus.Unauthorized) return {}

      throw e
    }
  }

}
