import { describe, expect, it } from 'vitest'

import {
  CommonFailure,
  HTTP_STATUS,
  ISSUE_CODE,
  ISSUE_METADATA,
  ISSUE_SCOPE,
} from '..'

describe('ISSUE_CODE', () => {

  it.each<[keyof typeof ISSUE_CODE, string]>([
    ['RejectIssue', `${ ISSUE_SCOPE.Reject }.0`],
    ['OperationFailed', `${ ISSUE_SCOPE.Reject }.1`],
    ['OperationCanceled', `${ ISSUE_SCOPE.Reject }.2`],
    ['OperationAborted', `${ ISSUE_SCOPE.Reject }.3`],
    ['OperationThrottled', `${ ISSUE_SCOPE.Reject }.4`],
    ['CommonIssue', `${ ISSUE_SCOPE.Common }.0`],
    ['Invalid', `${ ISSUE_SCOPE.Common }.1`],
    ['NilResult', `${ ISSUE_SCOPE.Common }.2`],
    ['ConditionIssue', `${ ISSUE_SCOPE.Common }.3`],
    ['NotFound', `${ ISSUE_SCOPE.Common }.4`],
    ['Exists', `${ ISSUE_SCOPE.Common }.5`],
    ['Empty', `${ ISSUE_SCOPE.Common }.6`],
    ['EmptyString', `${ ISSUE_SCOPE.Common }.6.1`],
    ['EmptyArray', `${ ISSUE_SCOPE.Common }.6.2`],
    ['EmptyObject', `${ ISSUE_SCOPE.Common }.6.3`],
    ['HttpIssue', `${ ISSUE_SCOPE.Http }.0`],
    ['Http400BadRequest', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.BadRequest }`],
    ['Http400ValidationIssue', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.BadRequest }.1`],
    ['Http401Unauthorized', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }`],
    ['Http401ApiKeyIssue', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.1`],
    ['Http401OAuthIssue', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.2`],
    ['Http401BearerIssue', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.3`],
    ['Http401BasicIssue', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.4`],
    ['Http401TokenIssue', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.5`],
    ['Http401InvalidCredentials', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.6`],
    ['Http401Exists', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.7`],
    ['Http401NotExists', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.8`],
    ['Http401Blocked', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.9`],
    ['Http401Authenticated', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.10`],
    ['Http401SessionIssue', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.11`],
    ['Http403Forbidden', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Forbidden }`],
    ['Http403AccessIssue', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Forbidden }.1`],
    ['Http403PermissionIssue', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Forbidden }.2`],
    ['Http404NotFound', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.NotFound }`],
    ['Http408RequestTimeout', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.RequestTimeout }`],
    ['Http500InternalServerError', `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.InternalServerError }`],
    ['SdkIssue', `${ ISSUE_SCOPE.Sdk }.0`],
    ['ConnectionIssue', `${ ISSUE_SCOPE.Sdk }.1`],
    ['DatabaseIssue', `${ ISSUE_SCOPE.Sdk }.2`],
    ['DatabaseSchemaIssue', `${ ISSUE_SCOPE.Sdk }.2.1`],
    ['DatabaseIndexIssue', `${ ISSUE_SCOPE.Sdk }.2.2`],
    ['DatabaseUniqueIssue', `${ ISSUE_SCOPE.Sdk }.2.3`],
    ['DatabaseQueryIssue', `${ ISSUE_SCOPE.Sdk }.2.4`],
    ['DatabaseTransactionIssue', `${ ISSUE_SCOPE.Sdk }.2.5`],
  ])('should keep %s derived from its scope and status', (key, expected) => {
    expect(ISSUE_CODE[key]).toBe(expected)
  })

})

describe('constants', () => {

  it.each([
    ['HTTP_STATUS', HTTP_STATUS],
    ['ISSUE_CODE', ISSUE_CODE],
    ['ISSUE_SCOPE', ISSUE_SCOPE],
  ])('should freeze %s', (_, value) => {
    expect(Object.isFrozen(value)).toBe(true)
  })

})

describe('ISSUE_METADATA', () => {

  it('should give every issue an empty metadata bag', () => {
    // When:
    const sut = new CommonFailure()

    // Then:
    expect(sut[ISSUE_METADATA]).toEqual({})
  })

  it('should NOT serialize the metadata bag', () => {
    // Given: an issue with metadata
    const sut = new CommonFailure()

    // When: it is serialized
    const json = JSON.parse(JSON.stringify(sut))

    // Then: only string-keyed fields survive
    expect(Object.getOwnPropertySymbols(json)).toEqual([])
  })

})
