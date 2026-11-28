export const API_KEYS_SERVICE = Symbol('api-keys-service')

/**
 * @description The `CacheStore` key of the verifications, one entry per key hash: the cache and the revocation that
 * drops an entry must name the same key.
 */
export const API_KEYS_CALLER_SHARED = 'api-keys.caller' as const

/**
 * @description The `QueueStore` key of the uses waiting to be written to `last_used_at`.
 */
export const API_KEYS_USED_SHARED = 'api-keys.used' as const
