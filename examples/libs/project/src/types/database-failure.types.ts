import type { SdkFailure } from '@ts-foundation/core/exceptions'

type DatabaseFailureArgs = {
  cause: unknown
  message: string
}

/**
 * @description A driver error whose SQLSTATE matches `code` becomes a failure of class `to`.
 */
export type DatabaseFailureRule = {
  code: RegExp
  to: new (args: DatabaseFailureArgs) => SdkFailure
}
