import type { AuthPrincipal } from '@packages/auth'

export type AuthClientConfig = {
  url: string
}

/**
 * @description What the client proved who it is with: an API key, or a session's access token.
 */
export type AuthClientCredential =
  | { key: string }
  | { token: string }

/**
 * @description A call as the client holding `credential`: the client's IP to forward, and a signal that cancels the
 * call, which `Timeout` also aborts at its deadline.
 */
export type AuthClientMeArgs = {
  credential: AuthClientCredential
  ip: string
  signal: AbortSignal
}

/**
 * @description What `auth` answered for a key or an access token: no caller for an unknown, expired or revoked one.
 */
export type AuthClientLookup = {
  caller?: AuthPrincipal
}
