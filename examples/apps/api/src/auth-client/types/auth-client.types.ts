import type { AuthCaller } from '@packages/auth'

export type AuthClientConfig = {
  url: string
}

/**
 * @description A call as the client of `key`: the client's IP to forward, and a signal that cancels the call, which
 * `Timeout` also aborts at its deadline.
 */
export type AuthClientMeArgs = {
  ip: string
  key: string
  signal: AbortSignal
}

/**
 * @description What `auth` answered for a key: no caller for an unknown or revoked key.
 */
export type AuthClientLookup = {
  caller?: AuthCaller
}
