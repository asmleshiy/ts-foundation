import { Broadcast } from '@ts-foundation/core/decorators'

import type { UserCreatedMessage } from '../types/users.types'

export const USERS_SERVICE = Symbol('users-service')

export const USER_CREATED = Broadcast.channel<UserCreatedMessage>('users:created')

/**
 * @description How an email is kept and compared, wherever one is set: lowercased and trimmed, at most 254 characters.
 */
export const USER_EMAIL_RULE = Object.freeze({
  case: 'lower',
  max: 254,
  trim: true,
} as const)

/**
 * @description The length of a password, wherever one is set: the route's body, the command's options and the
 * password the command reads from the standard input.
 */
export const USER_PASSWORD_RULE = Object.freeze({
  max: 128,
  min: 12,
} as const)
