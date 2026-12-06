import { Broadcast } from '@ts-foundation/core/decorators'

import type { SessionSignedInMessage } from '../types/sessions.types'

export const SESSIONS_SERVICE = Symbol('sessions-service')

export const ACCESS_TTL_MS = 900_000 as const

export const REFRESH_TTL_MS = 2_592_000_000 as const

/**
 * @description How long a rotated refresh token still answers with the pair it was rotated to: a caller racing the
 * rotation (two tabs, a retry) gets the same pair instead of a refusal.
 */
export const REFRESH_GRACE_MS = 10_000 as const

/**
 * @description The `CacheStore` key of the verifications, one entry per access hash: the cache and the logout,
 * refresh or disabling that drops an entry must name the same key.
 */
export const SESSIONS_CALLER_SHARED = 'sessions.caller' as const

/**
 * @description The `CacheStore` key of the pairs a refresh token was rotated to, kept `REFRESH_GRACE_MS`.
 */
export const SESSIONS_REFRESHED_SHARED = 'sessions.refreshed' as const

/**
 * @description The `LockStore` key of the rotations, one lease per refresh hash.
 */
export const SESSIONS_ROTATE_SHARED = 'sessions.rotate' as const

/**
 * @description The `RateStore` key of the logins, one window per email.
 */
export const SESSIONS_LOGIN_SHARED = 'sessions.login' as const

/**
 * @description The `QueueStore` key of the uses waiting to be written to `last_used_at`.
 */
export const SESSIONS_USED_SHARED = 'sessions.used' as const

/**
 * @description The `LockStore` key that lets one process run each hourly purge.
 */
export const SESSIONS_PURGE_SHARED = 'sessions.purge' as const

export const SESSION_SIGNED_IN = Broadcast.channel<SessionSignedInMessage>('sessions:signed-in')
