import {
  ConnectionFailure,
  DatabaseSchemaFailure,
  DatabaseTransactionFailure,
  DatabaseUniqueFailure,
} from '@ts-foundation/core/exceptions'

import type { DatabaseFailureRule } from '../types/database-failure.types'

/**
 * @description The failures of the driver errors `toDatabaseFailure` tells apart, by SQLSTATE: a unique violation, a
 * serialization failure or a deadlock, a missing table or column (class 42), a lost connection (class 08). Any other
 * error with a SQLSTATE is a `DatabaseQueryFailure`.
 */
export const DATABASE_FAILURE_RULES: readonly DatabaseFailureRule[] = Object.freeze([
  {
    code: /^23505$/,
    to: DatabaseUniqueFailure,
  },
  {
    code: /^(40001|40P01)$/,
    to: DatabaseTransactionFailure,
  },
  {
    code: /^42/,
    to: DatabaseSchemaFailure,
  },
  {
    code: /^08/,
    to: ConnectionFailure,
  },
])
