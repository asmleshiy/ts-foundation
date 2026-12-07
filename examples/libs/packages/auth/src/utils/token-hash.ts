import { createHash } from 'node:crypto'

/**
 * @description The SHA-256 of a token, hex: API keys and session tokens are random and long, so a fast hash suffices.
 * Both the app holding them and one asking it key their caches by it, never by the secret.
 */
export const tokenHashOf = (token: string): string => createHash('sha256')
  .update(token)
  .digest('hex')
