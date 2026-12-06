/**
 * @description What a verify service gets: the access token, and the IP of the client that sent it, for a service
 * that asks another app to forward.
 */
export type SessionVerifyArgs = {
  ip: string
  token: string
}
