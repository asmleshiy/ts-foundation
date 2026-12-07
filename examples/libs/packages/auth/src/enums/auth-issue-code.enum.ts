import { defineIssueCodes } from '@ts-foundation/core/exceptions'
import { ObjectValues } from '@ts-foundation/core/types'

/**
 * @description The codes of the auth package's failures, in scope 10: finer kinds of the library's `Unauthorized`
 * and `Forbidden`.
 */
export const AuthIssueCode = defineIssueCodes({
  ApiKey: '10.1',
  Permission: '10.2',
  Session: '10.3',
})

export type AuthIssueCode = ObjectValues<typeof AuthIssueCode>
