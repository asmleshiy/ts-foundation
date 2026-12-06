import type { AuthCaller, AuthPrincipal } from '@packages/auth'

export type SessionLoginArgs = {
  email: string
  ip: string
  password: string
}

export type SessionLogoutArgs = {
  caller: AuthCaller
  token?: string
}

/**
 * @description A session's tokens, shown once, and their ends in epoch milliseconds, as JSON and the shared cache
 * keep them.
 */
export type SessionPair = {
  access_expires_at: number
  access_token: string
  expires_at: number
  refresh_token: string
  session_id: string
}

/**
 * @description A cached verification: no session for an unknown or revoked access token or a disabled user; the
 * access token's end is checked on every use, so the entry never outlives it.
 */
export type SessionLookup = {
  session?: {
    access_expires_at: number
    id: string
    principal: AuthPrincipal
  }
}

/**
 * @description `sessions:signed-in`: a user logged in; no email, token or password.
 */
export type SessionSignedInMessage = {
  id: string
  ip: string
  session_id: string
}
