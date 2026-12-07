import type { Failure } from '@ts-foundation/core/exceptions'
import { ConnectionFailure, DatabaseFailure } from '@ts-foundation/core/exceptions'
import { DrizzleQueryError } from 'drizzle-orm'
import { DatabaseError } from 'pg'

import { DATABASE_FAILURE_RULES } from '../const/database-failure.const'
import type { DatabaseFailureRule } from '../types/database-failure.types'

const QUERY_FAILURE: Omit<DatabaseFailureRule, 'code'> = {
  kind: 'query',
  to: DatabaseFailure,
}

/**
 * @description Turns what a query threw into one of the library's failures, the original as `cause`: Drizzle wraps the
 * driver's error, whose SQLSTATE picks the failure by `DATABASE_FAILURE_RULES`, `args` holding it with the kind of a
 * `DatabaseFailure`. An error without a SQLSTATE comes from the connection (refused, timed out, terminated), so it is a
 * `ConnectionFailure`.
 */
export const toDatabaseFailure = (thrown: unknown): Failure => {
  const error = thrown instanceof DrizzleQueryError ? thrown.cause : thrown
  const message = error instanceof Error ? error.message : String(error)

  if (!(error instanceof DatabaseError) || !error.code) {
    return new ConnectionFailure({
      cause: thrown,
      message,
    })
  }

  const { code: sqlstate } = error
  const rule = DATABASE_FAILURE_RULES.find(({ code }) => code.test(sqlstate))
  const { kind, to: FailureClass } = rule ?? QUERY_FAILURE

  return new FailureClass({
    args: {
      sqlstate,
      ...kind === undefined ? {} : { kind },
    },
    cause: thrown,
    message,
  })
}
