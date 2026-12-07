import { ConflictFailure, ConnectionFailure, DatabaseFailure } from '@ts-foundation/core/exceptions'

import type { DatabaseFailureRule } from '../types/database-failure.types'

/**
 * @description The failures of the driver errors `toDatabaseFailure` tells apart, by SQLSTATE: a unique violation is a
 * conflict the caller can act on, a lost connection (class 08) a `ConnectionFailure`; a serialization failure or a
 * deadlock and a missing table or column (class 42) are a `DatabaseFailure` of their kind. Any other error with a
 * SQLSTATE is a `DatabaseFailure` of kind `query`.
 */
export const DATABASE_FAILURE_RULES: readonly DatabaseFailureRule[] = Object.freeze<DatabaseFailureRule[]>([
  {
    code: /^23505$/,
    to: ConflictFailure,
  },
  {
    code: /^(40001|40P01)$/,
    kind: 'transaction',
    to: DatabaseFailure,
  },
  {
    code: /^42/,
    kind: 'schema',
    to: DatabaseFailure,
  },
  {
    code: /^08/,
    to: ConnectionFailure,
  },
])
