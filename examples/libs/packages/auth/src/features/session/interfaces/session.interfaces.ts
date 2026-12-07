import type { AuthPrincipal } from '../../../types/auth.types'
import type { SessionVerifyArgs } from '../types/session.types'

/**
 * @description Finds the user of a session's access token: `undefined` for an unknown, expired or revoked one, or a
 * disabled user. `ip` is the client's, for a service that asks another app and forwards it.
 */
export interface SessionVerifyService {
  verify (args: SessionVerifyArgs): Promise<AuthPrincipal | undefined>
}
