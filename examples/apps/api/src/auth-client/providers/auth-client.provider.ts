import { SERVER_ISSUES_LOGGING } from '@examples/project'
import { HttpService } from '@nestjs/axios'
import { Injectable } from '@nestjs/common'
import type { AuthPrincipal } from '@packages/auth'
import { API_KEY_HEADER } from '@packages/auth/api-key'
import { SESSION_HEADER, SESSION_SCHEME } from '@packages/auth/session'
import { Method } from '@ts-foundation/core/decorators'
import {
  ConnectionFailure,
  HttpStatus,
  OperationThrottledIssue,
  OperationTimedOutIssue,
  UpstreamTimeoutFailure,
  UpstreamUnavailableFailure,
} from '@ts-foundation/core/exceptions'
import { Http } from '@ts-foundation/core/operators'

import type { AuthClientService } from '../interfaces/auth-client.interfaces'
import type { AuthClientCredential, AuthClientMeArgs } from '../types/auth-client.types'

type CallerBody = {
  data: AuthPrincipal
}

const headersOf = (credential: AuthClientCredential): Record<string, string> => 'key' in credential
  ? { [API_KEY_HEADER]: credential.key }
  : { [SESSION_HEADER]: `${ SESSION_SCHEME } ${ credential.token }` }

/**
 * @description `Http.fromError`, except for a 429: `auth` limits the client whose IP it was given, not this app, so
 * it goes on as the client's own `OperationThrottledIssue` and is not tried again.
 */
const throwAuthFailure = (e: unknown): never => {
  const failure = Http.fromError(e)

  if (failure instanceof UpstreamUnavailableFailure && failure.args?.status === HttpStatus.TooManyRequests) {
    throw new OperationThrottledIssue({ cause: failure })
  }

  throw failure
}

/**
 * @description The client of `auth`'s API, over this module's `HttpModule`. Every call forwards the client's IP, so
 * `auth` limits that client and not this app. `throwAuthFailure` turns an axios error into the library's upstream
 * failure for `Retry` to match; `TryCatch` reports what is left after the retries, a server error only.
 */
@Injectable()
export class AuthClientProvider implements AuthClientService {

  constructor (
    private readonly httpService: HttpService,
  ) {}

  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: ({ ip }: AuthClientMeArgs) => ({ ip }),
    },
  })
  @Method.Retry({
    count: 2,
    delay_ms: 200,
    where: [
      ConnectionFailure,
      OperationTimedOutIssue,
      UpstreamTimeoutFailure,
      UpstreamUnavailableFailure,
    ],
  })
  @Method.Timeout({ timeout_ms: 2_000 })
  async me ({ credential, ip, signal }: AuthClientMeArgs): Promise<AuthPrincipal | never> {
    const { data } = await this.httpService.axiosRef
      .get<CallerBody>('/auth/me', {
        headers: {
          ...headersOf(credential),
          'x-forwarded-for': ip,
        },
        signal,
      })
      .catch(throwAuthFailure)
    const { id, name, role } = data.data

    return { id, name, role }
  }

}
