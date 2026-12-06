export const SESSION_HEADER = 'authorization' as const

export const SESSION_SCHEME = 'Bearer' as const

/**
 * @description The prefixes of a session's access and refresh tokens: a refresh token sent as a bearer is refused
 * before any lookup.
 */
export const SESSION_ACCESS_PREFIX = 'st_' as const

export const SESSION_REFRESH_PREFIX = 'rt_' as const

export const SESSION_VERIFY_SERVICE = Symbol('session-verify-service')

/**
 * @description The `RateStore` key of the verifications, one window per client IP under it.
 */
export const SESSION_RATE_SHARED = 'auth.session' as const

/**
 * @description The errors `SessionStrategyProvider` answers on every route that names a role, for `Docs.Route`'s
 * `errors`; a route adds its own 403.
 */
export const SESSION_ERRORS = Object.freeze({
  401: 'The bearer token is not an access token, or it is unknown, expired or revoked',
  429: 'The client IP asked for too many verifications',
} as const)
