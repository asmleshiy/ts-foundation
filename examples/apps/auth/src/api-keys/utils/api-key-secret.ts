import { randomBytes } from 'node:crypto'

/**
 * @description A new secret: `ak_` and 32 random bytes in base64url.
 */
export const newApiKeySecret = (): string => `ak_${ randomBytes(32).toString('base64url') }`
