export const DATABASE_CONFIG = Symbol('database-config')

export const DATABASE_SERVICE = Symbol('database-service')

export const DATABASE_OPTIONS = Symbol('database-options')

/**
 * @description How long a query waits for a connection, a new one or a free one of the pool, before it fails, instead
 * of `pg`'s default of waiting forever.
 */
export const DATABASE_CONNECT_TIMEOUT_MS = 5_000

/**
 * @description The priority of the hook that connects to the database: after logging, before any hook that queries it.
 */
export const DATABASE_HOOK_PRIORITY = -900
