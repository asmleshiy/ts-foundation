import type { AuthCaller, AuthRole } from '@packages/auth'

export type UserCreateArgs = {
  caller: AuthCaller
  email: string
  name: string
  password: string
  role: AuthRole
}

export type UserDisableArgs = {
  caller: AuthCaller
  id: string
}

export type UserInsertArgs = {
  created_by?: string
  email: string
  name: string
  password: string
  role: AuthRole
}

export type UserIssueArgs = {
  email: string
  name: string
  password: string
  role: AuthRole
}

/**
 * @description `users:created`: a user was created, by a caller or the script; no email or password.
 */
export type UserCreatedMessage = {
  created_by?: string
  id: string
  role: AuthRole
}

/**
 * @description A user as the app's scripts see it.
 */
export type UserIssued = {
  disabled: boolean
  email: string
  id: string
  name: string
  role: AuthRole
}
