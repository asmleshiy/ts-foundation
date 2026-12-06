import { randomBytes } from 'node:crypto'

import { SESSION_ACCESS_PREFIX, SESSION_REFRESH_PREFIX } from '@packages/auth/session'

/**
 * @description A new access token: `st_` and 32 random bytes in base64url.
 */
export const newAccessToken = (): string => `${ SESSION_ACCESS_PREFIX }${ randomBytes(32).toString('base64url') }`

/**
 * @description A new refresh token: `rt_` and 32 random bytes in base64url.
 */
export const newRefreshToken = (): string => `${ SESSION_REFRESH_PREFIX }${ randomBytes(32).toString('base64url') }`
