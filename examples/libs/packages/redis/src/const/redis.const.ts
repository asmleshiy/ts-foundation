export const REDIS_CONFIG = Symbol('redis-config')

export const REDIS_SERVICE = Symbol('redis-service')

/**
 * @description A random value per `RedisModule.forFeature`, as `HttpModule.register` does: no two calls share a module,
 * so each importing module gets a `REDIS_SERVICE` of its own.
 */
export const REDIS_MODULE_ID = Symbol('redis-module-id')

export const REDIS_PATH = Symbol('redis-path')

/**
 * @description The priority of the hook that connects to Redis: after logging, before any hook that uses Redis.
 */
export const REDIS_HOOK_PRIORITY = -900
