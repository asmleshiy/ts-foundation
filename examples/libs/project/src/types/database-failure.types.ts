import type { Failure } from '@ts-foundation/core/exceptions'

/**
 * @description What a `DatabaseFailure` says it was, in its `args`.
 */
export type DatabaseFailureKind = 'query' | 'schema' | 'transaction'

/**
 * @description The `args` of a failure `toDatabaseFailure` gives: the driver error's SQLSTATE, and the kind of a
 * `DatabaseFailure`.
 */
export type DatabaseFailureArgs = {
  kind?: DatabaseFailureKind
  sqlstate: string
}

type DatabaseFailureClassArgs = {
  args: DatabaseFailureArgs
  cause: unknown
  message: string
}

/**
 * @description A driver error whose SQLSTATE matches `code` becomes a failure of class `to`, of kind `kind` when given.
 */
export type DatabaseFailureRule = {
  code: RegExp
  kind?: DatabaseFailureKind
  to: new (args: DatabaseFailureClassArgs) => Failure
}
