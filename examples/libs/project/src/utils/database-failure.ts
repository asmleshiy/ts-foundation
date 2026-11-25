import type { SdkFailure } from '@ts-foundation/core/exceptions'
import { ConnectionFailure, DatabaseQueryFailure } from '@ts-foundation/core/exceptions'
import { DrizzleQueryError } from 'drizzle-orm'
import { DatabaseError } from 'pg'

import { DATABASE_FAILURE_RULES } from '../const/database-failure.const'

/**
 * @description Turns what a query threw into one of the library's failures, the original as `cause`: Drizzle wraps the
 * driver's error, whose SQLSTATE picks the failure by `DATABASE_FAILURE_RULES`. An error without a SQLSTATE comes from
 * the connection (refused, timed out, terminated), so it is a `ConnectionFailure`.
 */
export const toDatabaseFailure = (thrown: unknown): SdkFailure => {
  const error = thrown instanceof DrizzleQueryError ? thrown.cause : thrown
  const message = error instanceof Error ? error.message : String(error)

  if (!(error instanceof DatabaseError) || !error.code) {
    return new ConnectionFailure({
      cause: thrown,
      message,
    })
  }

  const { code } = error
  const rule = DATABASE_FAILURE_RULES.find(({ code: pattern }) => pattern.test(code))
  const Failure = rule?.to ?? DatabaseQueryFailure

  return new Failure({
    cause: thrown,
    message,
  })
}
