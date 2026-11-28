import { createHash } from 'node:crypto'

/**
 * @description The SHA-256 of a key, hex: keys are random and long, so a fast hash suffices. Both the app holding the
 * keys and one asking it key their caches by it, never by the secret.
 */
export const apiKeyHashOf = (key: string): string => createHash('sha256')
  .update(key)
  .digest('hex')
