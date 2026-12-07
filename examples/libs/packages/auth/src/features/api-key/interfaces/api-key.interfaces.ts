import type { AuthPrincipal } from '../../../types/auth.types'
import type { ApiKeyVerifyArgs } from '../types/api-key.types'

/**
 * @description Finds the key behind an API key secret: `undefined` for an unknown or revoked key. `ip` is the client's, for a
 * service that asks another app and forwards it.
 */
export interface ApiKeyVerifyService {
  verify (args: ApiKeyVerifyArgs): Promise<AuthPrincipal | undefined>
}
