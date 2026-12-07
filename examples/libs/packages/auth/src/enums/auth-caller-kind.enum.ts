import { Enum, ObjectValues } from '@ts-foundation/core/types'

/**
 * @description How a caller proved who it is: an API key, for another service, or a user's session, for a person.
 */
export const AuthCallerKind = Object.freeze({
  ApiKey: 'api_key',
  Session: 'session',
} as const satisfies Enum<string>)

export type AuthCallerKind = ObjectValues<typeof AuthCallerKind>
