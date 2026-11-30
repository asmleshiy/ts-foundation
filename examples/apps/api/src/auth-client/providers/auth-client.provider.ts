import { SERVER_ISSUES_LOGGING } from '@examples/project'
import { HttpService } from '@nestjs/axios'
import { Injectable } from '@nestjs/common'
import type { AuthCaller } from '@packages/auth'
import { API_KEY_HEADER } from '@packages/auth/api-key'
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
import type { AuthClientMeArgs } from '../types/auth-client.types'

type CallerBody = {
  data: AuthCaller
}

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
  async me ({ ip, key, signal }: AuthClientMeArgs): Promise<AuthCaller | never> {
    const { data } = await this.httpService.axiosRef
      .get<CallerBody>('/api-keys/me', {
        headers: {
          [API_KEY_HEADER]: key,
          'x-forwarded-for': ip,
        },
        signal,
      })
      .catch(throwAuthFailure)
    const { id, name, role } = data.data

    return { id, name, role }
  }

}
