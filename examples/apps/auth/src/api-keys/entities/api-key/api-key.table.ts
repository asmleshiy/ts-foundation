import {
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

import { authRole, users } from '../../../users/entities/user/user.table'

/**
 * @description The API keys, each owned by a user: a key is revoked, never deleted; only its SHA-256 hash is kept,
 * with the first characters of the secret to tell keys apart.
 */
export const apiKeys = pgTable('api_keys', {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  role: authRole().notNull(),
  key_hash: text().notNull().unique(),
  key_prefix: text().notNull(),
  user_id: uuid().notNull().references(() => users.id),
  created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  last_used_at: timestamp({ withTimezone: true }),
  revoked_at: timestamp({ withTimezone: true }),
})
