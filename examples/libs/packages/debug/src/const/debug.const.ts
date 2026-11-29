export const DEBUG_CONFIG = Symbol('debug-config')

export const DEBUG_SERVICE = Symbol('debug-service')

/**
 * @description The priority of the hook that sets up logging, before any other `Bootstrap.OnCreate` hook.
 */
export const DEBUG_HOOK_PRIORITY = -1_000

export const REDACTED_CENSOR = '***REDACTED***'

/**
 * @description The keys whose values are never written: at the top of a record, inside its `args` and one level
 * deeper (`args.failure_args`).
 */
export const REDACTED_KEYS = Object.freeze([
  'access_token',
  'api_key',
  'authorization',
  'cookie',
  'password',
  'refresh_token',
  'secret',
  'token',
  'x-api-key',
])
