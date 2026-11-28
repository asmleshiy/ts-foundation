import { createHash, randomBytes } from 'node:crypto'

/**
 * @description A new secret: `ak_` and 32 random bytes in base64url.
 */
export const newApiKeySecret = (): string => `ak_${ randomBytes(32).toString('base64url') }`

/**
 * @description The SHA-256 of a secret, hex: keys are random and long, so a fast hash suffices.
 */
export const apiKeyHashOf = (key: string): string => createHash('sha256')
  .update(key)
  .digest('hex')
