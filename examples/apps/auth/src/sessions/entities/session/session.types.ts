import type { UserRow } from '../../../users/entities/user/user.types'

import type { sessions } from './session.table'

export type SessionRow = typeof sessions.$inferSelect

/**
 * @description The token hash a session is found by.
 */
export type SessionFindArgs =
  | { access_hash: string }
  | { refresh_hash: string }

/**
 * @description A session with the fields of its user a verification needs.
 */
export type SessionWithUser = {
  session: SessionRow
  user: Pick<UserRow, 'disabled_at' | 'name' | 'role'>
}

/**
 * @description A rotation: the session's new token hashes and ends, written only while its refresh hash is still
 * `refresh_hash`.
 */
export type SessionRotateArgs = {
  access_expires_at: Date
  access_hash: string
  expires_at: Date
  id: string
  next_refresh_hash: string
  refresh_hash: string
}

/**
 * @description One use of a session, waiting in the `QueueStore`: `used_at` in epoch milliseconds, as JSON keeps it.
 */
export type SessionTouchArgs = {
  id: string
  used_at: number
}
