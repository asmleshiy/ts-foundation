import {
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

import { users } from '../../../users/entities/user/user.table'

/**
 * @description The sessions of users: only the SHA-256 hashes of their tokens are kept, the refresh hash before the
 * last rotation as `previous_hash`, so its reuse is told from an unknown token.
 */
export const sessions = pgTable('sessions', {
  id: uuid().primaryKey().defaultRandom(),
  user_id: uuid().notNull().references(() => users.id),
  access_hash: text().notNull().unique(),
  refresh_hash: text().notNull().unique(),
  previous_hash: text(),
  access_expires_at: timestamp({ withTimezone: true }).notNull(),
  expires_at: timestamp({ withTimezone: true }).notNull(),
  created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  rotated_at: timestamp({ withTimezone: true }),
  last_used_at: timestamp({ withTimezone: true }),
  revoked_at: timestamp({ withTimezone: true }),
}, table => [
  index('sessions_previous_hash_idx').on(table.previous_hash),
  index('sessions_user_id_idx').on(table.user_id),
])
