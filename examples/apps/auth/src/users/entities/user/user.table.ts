import { AuthRole } from '@packages/auth'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import {
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

/**
 * @description The roles of users and API keys, shared by both tables.
 */
export const authRole = pgEnum('auth_role', [
  AuthRole.Owner,
  AuthRole.Admin,
  AuthRole.Editor,
  AuthRole.Viewer,
])

/**
 * @description The users: a user is disabled, never deleted; only the scrypt hash of the password is kept.
 */
export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(),
  email: text().notNull().unique(),
  name: text().notNull(),
  password_hash: text().notNull(),
  role: authRole().notNull(),
  created_by: uuid().references((): AnyPgColumn => users.id),
  created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  disabled_at: timestamp({ withTimezone: true }),
})
