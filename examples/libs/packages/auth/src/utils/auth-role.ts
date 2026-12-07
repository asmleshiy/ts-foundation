import { AuthRole } from '../enums/auth-role.enum'

const RANKS = Object.freeze({
  [AuthRole.Owner]: 4,
  [AuthRole.Admin]: 3,
  [AuthRole.Editor]: 2,
  [AuthRole.Viewer]: 1,
} as const satisfies Record<AuthRole, number>)

/**
 * @description `true` when `role` ranks above `other`.
 */
export const isRoleAbove = (role: AuthRole, other: AuthRole): boolean => RANKS[role] > RANKS[other]

/**
 * @description `true` when `role` is `other` or ranks above it.
 */
export const isRoleAtLeast = (role: AuthRole, other: AuthRole): boolean => RANKS[role] >= RANKS[other]
