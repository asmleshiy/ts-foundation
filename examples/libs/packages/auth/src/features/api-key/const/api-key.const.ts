export const API_KEY_HEADER = 'x-api-key' as const

export const API_KEY_VERIFY_SERVICE = Symbol('api-key-verify-service')

/**
 * @description The `RateStore` key of the verifications, one window per client IP under it.
 */
export const API_KEY_RATE_SHARED = 'auth.api-key' as const

/**
 * @description The errors `ApiKeyStrategyProvider` answers on every route that names a role, for `Docs.Route`'s
 * `errors`; a route adds its own 403.
 */
export const API_KEY_ERRORS = Object.freeze({
  401: 'The x-api-key header is missing, or the key is unknown or revoked',
  429: 'The client IP asked for too many verifications',
} as const)
