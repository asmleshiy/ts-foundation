import { SESSION_SCHEME } from '../const/session.const'

const BEARER = new RegExp(`^${ SESSION_SCHEME }\\s+(\\S+)\\s*$`, 'i')

/**
 * @description The token of an `Authorization: Bearer` header; `undefined` for a missing header or another scheme.
 */
export const sessionTokenOf = (header: string | string[] | undefined): string | undefined => {
  if (typeof header !== 'string') return undefined

  const [, token] = BEARER.exec(header) ?? []

  return token
}
