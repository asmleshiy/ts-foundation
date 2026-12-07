import { Inject, Injectable } from '@nestjs/common'
import { Method } from '@ts-foundation/core/decorators'
import type { FastifyRequest } from 'fastify'

import { AuthCallerKind } from '../../../enums/auth-caller-kind.enum'
import { SessionFailure } from '../../../failures/auth.failures'
import type { AuthStrategy } from '../../../interfaces/auth.interfaces'
import type { AuthCaller } from '../../../types/auth.types'
import {
  SESSION_ACCESS_PREFIX,
  SESSION_HEADER,
  SESSION_RATE_SHARED,
  SESSION_VERIFY_SERVICE,
} from '../const/session.const'
import type { SessionVerifyService } from '../interfaces/session.interfaces'
import { sessionTokenOf } from '../utils/session-token'

type CheckArgs = {
  ip: string
  token: string
}

/**
 * @description Proves who calls by an `Authorization: Bearer` access token, matching a request that carries a bearer.
 * The client IP is Fastify's `request.ip`, which follows `X-Forwarded-For` when the app trusts its proxy.
 */
@Injectable()
export class SessionStrategyProvider implements AuthStrategy {

  constructor (
    @Inject(SESSION_VERIFY_SERVICE)
    private readonly verifyService: SessionVerifyService,
  ) {}

  matches (request: FastifyRequest): boolean {
    return sessionTokenOf(request.headers[SESSION_HEADER]) !== undefined
  }

  async authenticate (request: FastifyRequest): Promise<AuthCaller> {
    return this.verify({
      ip: request.ip,
      token: sessionTokenOf(request.headers[SESSION_HEADER]) ?? '',
    })
  }

  /**
   * @description The caller of an access token: `SessionFailure` for one that is not an access token, or unknown,
   * expired or revoked. Each client IP gets 60 verifications a minute across the app's processes; over them, the call
   * rejects at once with `OperationThrottledIssue` (429).
   */
  @Method.Throttle({
    by: ({ ip }: CheckArgs) => ip,
    limit: 60,
    per_ms: 60_000,
    shared: SESSION_RATE_SHARED,
    timeout_ms: 0,
  })
  private async verify ({ ip, token }: CheckArgs): Promise<AuthCaller | never> {
    if (!token.startsWith(SESSION_ACCESS_PREFIX)) {
      throw new SessionFailure({ message: 'The bearer token is not an access token' })
    }

    const principal = await this.verifyService.verify({ ip, token })

    if (!principal) throw new SessionFailure({ message: 'The session is unknown, expired or revoked' })

    return {
      ...principal,
      kind: AuthCallerKind.Session,
    }
  }

}
