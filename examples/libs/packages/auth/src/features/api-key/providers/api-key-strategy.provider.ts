import { Inject, Injectable } from '@nestjs/common'
import { Method } from '@ts-foundation/core/decorators'
import type { FastifyRequest } from 'fastify'

import { AuthCallerKind } from '../../../enums/auth-caller-kind.enum'
import { ApiKeyFailure } from '../../../failures/auth.failures'
import type { AuthStrategy } from '../../../interfaces/auth.interfaces'
import type { AuthCaller } from '../../../types/auth.types'
import {
  API_KEY_HEADER,
  API_KEY_RATE_SHARED,
  API_KEY_VERIFY_SERVICE,
} from '../const/api-key.const'
import type { ApiKeyVerifyService } from '../interfaces/api-key.interfaces'

/**
 * @description A request's key, missing when it sent no `x-api-key` header.
 */
type CheckArgs = {
  ip: string
  key?: string
}

/**
 * @description Proves who calls by the `x-api-key` header, matching a request that carries it. The client IP is
 * Fastify's `request.ip`, which follows `X-Forwarded-For` when the app trusts its proxy.
 */
@Injectable()
export class ApiKeyStrategyProvider implements AuthStrategy {

  constructor (
    @Inject(API_KEY_VERIFY_SERVICE)
    private readonly verifyService: ApiKeyVerifyService,
  ) {}

  matches (request: FastifyRequest): boolean {
    return request.headers[API_KEY_HEADER] !== undefined
  }

  async authenticate (request: FastifyRequest): Promise<AuthCaller> {
    const header = request.headers[API_KEY_HEADER]

    return this.verify({
      ip: request.ip,
      key: typeof header === 'string' ? header : undefined,
    })
  }

  /**
   * @description The caller of `key`: `ApiKeyFailure` for a missing, unknown or revoked key. Each client IP
   * gets 60 verifications a minute across the app's processes; over them, the call rejects at once with
   * `OperationThrottledIssue` (429).
   */
  @Method.Throttle({
    by: ({ ip }: CheckArgs) => ip,
    limit: 60,
    per_ms: 60_000,
    shared: API_KEY_RATE_SHARED,
    timeout_ms: 0,
  })
  private async verify ({ ip, key }: CheckArgs): Promise<AuthCaller | never> {
    if (!key) throw new ApiKeyFailure({ message: `The ${ API_KEY_HEADER } header is missing` })

    const principal = await this.verifyService.verify({ ip, key })

    if (!principal) throw new ApiKeyFailure({ message: 'The API key is unknown or revoked' })

    return {
      ...principal,
      kind: AuthCallerKind.ApiKey,
    }
  }

}
