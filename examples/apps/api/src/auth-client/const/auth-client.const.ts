export const AUTH_CLIENT_CONFIG = Symbol('auth-client-config')

export const AUTH_CLIENT_SERVICE = Symbol('auth-client-service')

/**
 * @description The `CacheStore` key of the verifications `auth` answered, one entry per key hash, in this app's
 * namespace.
 */
export const AUTH_CLIENT_CALLER_SHARED = 'auth-client.caller' as const
