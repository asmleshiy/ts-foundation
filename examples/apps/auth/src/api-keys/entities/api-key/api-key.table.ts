import { AuthRole } from '@packages/auth'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import {
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

export const apiKeyRole = pgEnum('api_key_role', [
  AuthRole.Owner,
  AuthRole.Admin,
  AuthRole.Editor,
  AuthRole.Viewer,
])

/**
 * @description The API keys: a key is revoked, never deleted; only its SHA-256 hash is kept, with the first
 * characters of the secret to tell keys apart.
 */
export const apiKeys = pgTable('api_keys', {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  role: apiKeyRole().notNull(),
  key_hash: text().notNull().unique(),
  key_prefix: text().notNull(),
  created_by: uuid().references((): AnyPgColumn => apiKeys.id),
  created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  last_used_at: timestamp({ withTimezone: true }),
  revoked_at: timestamp({ withTimezone: true }),
})
