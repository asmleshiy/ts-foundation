import { SERVER_ISSUES_LOGGING } from '@examples/project'
import { Injectable } from '@nestjs/common'
import type { AuthCaller, AuthPrincipal } from '@packages/auth'
import {
  AuthCallerKind,
  PermissionFailure,
  SessionFailure,
  tokenHashOf,
} from '@packages/auth'
import type { SessionVerifyArgs, SessionVerifyService } from '@packages/auth/session'
import { SESSION_REFRESH_PREFIX } from '@packages/auth/session'
import { Class, Method } from '@ts-foundation/core/decorators'
import { ConflictFailure } from '@ts-foundation/core/exceptions'
import { Resolve } from '@ts-foundation/core/operators'

import { normalEmailOf } from '../../users/utils/email'
import { dummyPasswordHash, verifyPassword } from '../../users/utils/password'
import {
  ACCESS_TTL_MS,
  REFRESH_GRACE_MS,
  REFRESH_TTL_MS,
  SESSION_SIGNED_IN,
  SESSIONS_CALLER_SHARED,
  SESSIONS_LOGIN_SHARED,
  SESSIONS_PURGE_SHARED,
  SESSIONS_REFRESHED_SHARED,
  SESSIONS_ROTATE_SHARED,
  SESSIONS_USED_SHARED,
} from '../const/sessions.const'
import { AuthMeResponseDto } from '../dto/auth-me-response.dto'
import { SessionTokensResponseDto } from '../dto/session-tokens-response.dto'
import { SessionsRepository } from '../entities/session/session.repository'
import type { SessionTouchArgs } from '../entities/session/session.types'
import type { SessionsService } from '../interfaces/sessions.interfaces'
import type {
  SessionLoginArgs,
  SessionLogoutArgs,
  SessionLookup,
  SessionPair,
  SessionSignedInMessage,
} from '../types/sessions.types'
import { newAccessToken, newRefreshToken } from '../utils/session-token'

const tokensOf = (pair: SessionPair): SessionTokensResponseDto => Object.assign(new SessionTokensResponseDto(), {
  access_expires_at: new Date(pair.access_expires_at),
  access_token: pair.access_token,
  expires_at: new Date(pair.expires_at),
  refresh_token: pair.refresh_token,
})

/**
 * @description Logs users in and out, rotates their tokens and verifies an access token for the guard: a login is
 * limited per email across processes, a verification cached in the shared cache and dropped on logout, rotation or
 * disabling, a refresh token rotated once however many callers race it, each use written to `last_used_at` in
 * batches, and the sessions over a day past their end purged hourly by one process.
 */
@Injectable()
@Class.Active()
export class SessionsProvider implements SessionsService, SessionVerifyService {

  constructor (
    private readonly repository: SessionsRepository,
  ) {}

  /**
   * @description A new session for an email and password. An unknown email, a wrong password and a disabled user get
   * the same `SessionFailure`, an unknown email checked against a fixed hash, so neither the answer nor its time tells
   * them apart. Each email gets 5 attempts a minute across the app's processes; over them, the call rejects at once
   * with `OperationThrottledIssue` (429).
   */
  @Method.Throttle({
    by: ({ email }: SessionLoginArgs) => normalEmailOf(email),
    limit: 5,
    per_ms: 60_000,
    shared: SESSIONS_LOGIN_SHARED,
    timeout_ms: 0,
  })
  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: ({ ip }: SessionLoginArgs) => ({ ip }),
    },
  })
  async login ({ email, ip, password }: SessionLoginArgs): Promise<SessionTokensResponseDto | never> {
    const user = await this.repository.findUserByEmail(normalEmailOf(email))
    const matches = await verifyPassword(password, user?.password_hash ?? await dummyPasswordHash())

    if (!user || !matches || user.disabled_at) {
      throw new SessionFailure({ message: 'The email or the password is wrong' })
    }

    const pair = await this.open(user.id)

    void this
      .dispatchSignedIn({
        id: user.id,
        ip,
        session_id: pair.session_id,
      })
      .catch(Resolve.asVoid)

    return tokensOf(pair)
  }

  /**
   * @description Revokes the session of the calling access token and drops its cached verification in every process.
   */
  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: ({ caller }: SessionLogoutArgs) => ({ caller_id: caller.id }),
    },
  })
  async logout ({ caller, token }: SessionLogoutArgs): Promise<void | never> {
    if (caller.kind !== AuthCallerKind.Session || !token) {
      throw new PermissionFailure({ message: 'Only a session logs out; an API key is revoked' })
    }

    const access_hash = tokenHashOf(token)
    const found = await this.repository.findOne({ where: { access_hash } })

    if (!found) return

    await this.repository.revoke(found.id)
    await this.forgetAccess(access_hash)
  }

  @Method.TryCatch({ logging: SERVER_ISSUES_LOGGING })
  me ({ id, kind, name, role }: AuthCaller): AuthMeResponseDto {
    return Object.assign(new AuthMeResponseDto(), { id, kind, name, role })
  }

  /**
   * @description A new pair for a refresh token, the old pair refused from then on.
   */
  @Method.TryCatch({ logging: SERVER_ISSUES_LOGGING })
  async refresh (refresh_token: string): Promise<SessionTokensResponseDto | never> {
    if (!refresh_token.startsWith(SESSION_REFRESH_PREFIX)) {
      throw new SessionFailure({ message: 'The token is not a refresh token' })
    }

    return tokensOf(await this.rotate(tokenHashOf(refresh_token)))
  }

  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: (user_id: string) => ({ user_id }),
    },
  })
  async revokeOwnedBy (user_id: string): Promise<void | never> {
    const rows = await this.repository.revokeOwnedBy(user_id)

    await Promise.all(rows.map(({ access_hash }) => this.forgetAccess(access_hash)))
  }

  /**
   * @description The user of an access token, `undefined` for an unknown, expired or revoked one or a disabled user,
   * the client IP left unused: this is the app holding the sessions. A session's use is noted for `last_used_at`
   * without waiting for it.
   */
  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: ({ ip }: SessionVerifyArgs) => ({ ip }),
    },
  })
  async verify ({ token }: SessionVerifyArgs): Promise<AuthPrincipal | undefined | never> {
    const { session } = await this.findSession(tokenHashOf(token))

    if (!session || session.access_expires_at <= Date.now()) return undefined

    void this
      .touchSession(session.id)
      .catch(Resolve.asVoid)

    return session.principal
  }

  @Method.Broadcast({ channel: SESSION_SIGNED_IN })
  private async dispatchSignedIn (message: SessionSignedInMessage): Promise<SessionSignedInMessage> {
    return message
  }

  @Method.HashTable({
    by: (access_hash: string) => access_hash,
    shared: SESSIONS_CALLER_SHARED,
    ttl_ms: 60_000,
  })
  private async findSession (access_hash: string): Promise<SessionLookup | never> {
    const found = await this.repository.findWithUser({ access_hash })

    if (!found || found.session.revoked_at || found.user.disabled_at) return {}

    const { session, user } = found

    return {
      session: {
        access_expires_at: session.access_expires_at.getTime(),
        id: session.id,
        principal: {
          id: session.user_id,
          name: user.name,
          role: user.role,
        },
      },
    }
  }

  private async forgetAccess (access_hash: string): Promise<void> {
    await Method.forget({
      id: access_hash,
      shared: SESSIONS_CALLER_SHARED,
    })
  }

  private async open (user_id: string): Promise<SessionPair | never> {
    const access_token = newAccessToken()
    const refresh_token = newRefreshToken()
    const now = Date.now()
    const row = await this.repository.insert({
      values: {
        access_expires_at: new Date(now + ACCESS_TTL_MS),
        access_hash: tokenHashOf(access_token),
        expires_at: new Date(now + REFRESH_TTL_MS),
        refresh_hash: tokenHashOf(refresh_token),
        user_id,
      },
    })

    return {
      access_expires_at: row.access_expires_at.getTime(),
      access_token,
      expires_at: row.expires_at.getTime(),
      refresh_token,
      session_id: row.id,
    }
  }

  /**
   * @description Removes the sessions over a day past their end or their revocation, every hour, one process a run.
   */
  @Method.Cron({
    at: '0 * * * *',
    shared: SESSIONS_PURGE_SHARED,
  })
  @Method.TryCatch({ logging: true })
  private async purge (): Promise<void> {
    await this.repository.purge()
  }

  /**
   * @description A refresh hash no session holds: the one before a session's last rotation is reuse, a copy of the
   * token in other hands, so the session is revoked; a rotation moments ago means a caller that missed the cached
   * pair, told to retry; any other is unknown.
   */
  private async refuseUnknown (refresh_hash: string): Promise<never> {
    const previous = await this.repository.findOne({ where: { previous_hash: refresh_hash } })

    if (!previous || previous.revoked_at) {
      throw new SessionFailure({ message: 'The refresh token is unknown or revoked' })
    }

    if (previous.rotated_at && previous.rotated_at.getTime() + REFRESH_GRACE_MS > Date.now()) {
      throw new ConflictFailure({ message: 'The session was rotated moments ago; retry' })
    }

    await this.repository.revoke(previous.id)
    await this.forgetAccess(previous.access_hash)

    throw new SessionFailure({ message: 'The refresh token was used before; the session is revoked' })
  }

  /**
   * @description Rotates a session's tokens. A caller within `REFRESH_GRACE_MS` of a rotation gets the same pair from
   * the shared cache; one rotation of a token at a time across processes, a caller racing it elsewhere rejected with
   * `OperationAbortedIssue` (409). The write itself holds only while the session still has the token, so a rotation
   * that lost the race writes nothing.
   */
  @Method.HashTable({
    by: (refresh_hash: string) => refresh_hash,
    shared: SESSIONS_REFRESHED_SHARED,
    ttl_ms: REFRESH_GRACE_MS,
  })
  @Method.Single({
    by: (refresh_hash: string) => refresh_hash,
    error: true,
    shared: SESSIONS_ROTATE_SHARED,
  })
  private async rotate (refresh_hash: string): Promise<SessionPair | never> {
    const found = await this.repository.findWithUser({ refresh_hash })

    if (!found) return this.refuseUnknown(refresh_hash)

    const { session, user } = found

    if (session.revoked_at || session.expires_at.getTime() <= Date.now() || user.disabled_at) {
      throw new SessionFailure({ message: 'The session is expired or revoked' })
    }

    const access_token = newAccessToken()
    const refresh_token = newRefreshToken()
    const now = Date.now()
    const row = await this.repository.rotate({
      access_expires_at: new Date(now + ACCESS_TTL_MS),
      access_hash: tokenHashOf(access_token),
      expires_at: new Date(now + REFRESH_TTL_MS),
      id: session.id,
      next_refresh_hash: tokenHashOf(refresh_token),
      refresh_hash,
    })

    if (!row) throw new ConflictFailure({ message: 'The session was rotated by another call; retry' })

    await this.forgetAccess(session.access_hash)

    return {
      access_expires_at: row.access_expires_at.getTime(),
      access_token,
      expires_at: row.expires_at.getTime(),
      refresh_token,
      session_id: row.id,
    }
  }

  /**
   * @description Queues one use of a session per process every 5 seconds at most, however often it is verified.
   */
  @Method.HashTable({
    by: (id: string) => id,
    ttl_ms: 5_000,
  })
  private async touchSession (id: string): Promise<void> {
    await this.touch([{
      id,
      used_at: Date.now(),
    }])
  }

  /**
   * @description Writes a batch of uses, the latest per session; a batch sent again after a crash is harmless.
   */
  @Method.Bulk<SessionTouchArgs>({
    amount: 100,
    per_ms: 5_000,
    shared: SESSIONS_USED_SHARED,
  })
  @Method.TryCatch({ logging: true })
  private async touch (uses: SessionTouchArgs[]): Promise<void> {
    const latest = new Map<string, number>()

    uses.forEach(({ id, used_at }) =>
      latest.set(id, Math.max(latest.get(id) ?? 0, used_at)),
    )

    await this.repository
      .touch(
        [...latest].map(([id, used_at]) => ({ id, used_at })),
      )
  }

}
