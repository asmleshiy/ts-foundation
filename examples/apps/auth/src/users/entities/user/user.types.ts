import type { users } from './user.table'

export type UserRow = typeof users.$inferSelect
