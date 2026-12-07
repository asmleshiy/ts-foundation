/**
 * @description What a verify service gets: the key, and the IP of the client that sent it, for a service that asks
 * another app to forward.
 */
export type ApiKeyVerifyArgs = {
  ip: string
  key: string
}
