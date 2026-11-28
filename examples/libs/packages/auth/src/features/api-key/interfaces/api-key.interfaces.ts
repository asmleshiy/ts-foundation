import type { AuthCaller } from '../../../types/auth.types'

/**
 * @description Finds the caller of an API key: `undefined` for an unknown or revoked key.
 */
export interface ApiKeyVerifyService {
  verify (key: string): Promise<AuthCaller | undefined>
}
