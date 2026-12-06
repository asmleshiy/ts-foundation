import { faker } from '@faker-js/faker'
import type { AuthRole } from '@packages/auth'
import { apiKeyHashOf } from '@packages/auth/api-key'
import type { Pool } from 'pg'

import { hashPassword } from '../../src/users/utils/password'

export type StoredKey = {
  id: string
  key: string
}

export type StoredUser = {
  email: string
  id: string
  password: string
}

type InsertKeyArgs = {
  role: AuthRole
  user_id: string
}

/**
 * A user written straight into the table, as `issue` would write it, with the password it logs in with.
 */
export const insertUser = async (database: Pool, role: AuthRole): Promise<StoredUser> => {
  const email = faker.internet.email().toLowerCase()
  const password = faker.internet.password({ length: 16 })
  const { rows: [row] } = await database.query<{ id: string }>(
    'insert into users (email, name, password_hash, role) values ($1, $2, $3, $4) returning id',
    [email, faker.person.fullName(), await hashPassword(password), role],
  )

  return {
    email,
    id: (row as { id: string }).id,
    password,
  }
}

/**
 * A key written straight into the table, as `issue` would write it, owned by `user_id`.
 */
export const insertKey = async (database: Pool, { role, user_id }: InsertKeyArgs): Promise<StoredKey> => {
  const key = `ak_${ faker.string.alphanumeric(43) }`
  const { rows: [row] } = await database.query<{ id: string }>(
    'insert into api_keys (name, role, key_hash, key_prefix, user_id) values ($1, $2, $3, $4, $5) returning id',
    [faker.lorem.word(), role, apiKeyHashOf(key), key.slice(0, 10), user_id],
  )

  return {
    id: (row as { id: string }).id,
    key,
  }
}
