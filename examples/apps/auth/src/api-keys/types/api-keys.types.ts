import type { AuthCaller, AuthPrincipal, AuthRole } from '@packages/auth'

import type { ApiKeyRow } from '../entities/api-key/api-key.types'

export type ApiKeyCreateArgs = {
  caller: AuthCaller
  name: string
  role: AuthRole
}

export type ApiKeyInsertArgs = {
  name: string
  role: AuthRole
  user_id: string
}

/**
 * @description A key just inserted: its row and its secret, which only this answer holds.
 */
export type ApiKeyInserted = {
  key: string
  row: ApiKeyRow
}

export type ApiKeyIssueArgs = {
  name: string
  role: AuthRole
  user_id: string
}

/**
 * @description A key just created, with its secret, shown this once.
 */
export type ApiKeyIssued = {
  id: string
  key: string
  name: string
  role: AuthRole
  user_id: string
}

export type ApiKeyRevokeArgs = {
  caller: AuthCaller
  id: string
}

/**
 * @description A cached verification: no caller for an unknown or revoked key.
 */
export type ApiKeyLookup = {
  caller?: AuthPrincipal
}
