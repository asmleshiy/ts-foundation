export const AUTH_ROLE_METADATA = 'auth:role' as const

export const AUTH_STRATEGIES = Symbol('auth-strategies')

/**
 * @description The errors the guard answers on every route that names a role with a key and a session strategy, for
 * `Docs.Route`'s `errors`; a route adds its own 403.
 */
export const AUTH_ERRORS = Object.freeze({
  401: 'No x-api-key or bearer token, or the key or session is unknown, expired or revoked',
  429: 'The client IP asked for too many verifications',
} as const)
