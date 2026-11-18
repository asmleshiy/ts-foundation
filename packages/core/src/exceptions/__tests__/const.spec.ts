import { describe, expect, it } from 'vitest'

import {
  HttpStatus,
  ISSUE_METADATA,
  IssueCode,
  IssueScope,
  typeofIssueCode,
} from '..'

describe('IssueCode', () => {

  it.each<[keyof typeof IssueCode, string]>([
    ['RejectIssue', `${ IssueScope.Reject }.0`],
    ['OperationFailed', `${ IssueScope.Reject }.1`],
    ['OperationCanceled', `${ IssueScope.Reject }.2`],
    ['OperationAborted', `${ IssueScope.Reject }.3`],
    ['OperationThrottled', `${ IssueScope.Reject }.4`],
    ['OperationTimedOut', `${ IssueScope.Reject }.5`],
    ['CommonIssue', `${ IssueScope.Common }.0`],
    ['Invalid', `${ IssueScope.Common }.1`],
    ['NilResult', `${ IssueScope.Common }.2`],
    ['ConditionIssue', `${ IssueScope.Common }.3`],
    ['NotFound', `${ IssueScope.Common }.4`],
    ['Exists', `${ IssueScope.Common }.5`],
    ['Empty', `${ IssueScope.Common }.6`],
    ['EmptyString', `${ IssueScope.Common }.6.1`],
    ['EmptyArray', `${ IssueScope.Common }.6.2`],
    ['EmptyObject', `${ IssueScope.Common }.6.3`],
    ['RuntimeIssue', `${ IssueScope.Common }.7`],
    ['TypeIssue', `${ IssueScope.Common }.7.1`],
    ['HttpIssue', `${ IssueScope.Http }.0`],
    ['Http400BadRequest', `${ IssueScope.Http }.${ HttpStatus.BadRequest }`],
    ['Http400ValidationIssue', `${ IssueScope.Http }.${ HttpStatus.BadRequest }.1`],
    ['Http401Unauthorized', `${ IssueScope.Http }.${ HttpStatus.Unauthorized }`],
    ['Http401ApiKeyIssue', `${ IssueScope.Http }.${ HttpStatus.Unauthorized }.1`],
    ['Http401OAuthIssue', `${ IssueScope.Http }.${ HttpStatus.Unauthorized }.2`],
    ['Http401BearerIssue', `${ IssueScope.Http }.${ HttpStatus.Unauthorized }.3`],
    ['Http401BasicIssue', `${ IssueScope.Http }.${ HttpStatus.Unauthorized }.4`],
    ['Http401TokenIssue', `${ IssueScope.Http }.${ HttpStatus.Unauthorized }.5`],
    ['Http401InvalidCredentials', `${ IssueScope.Http }.${ HttpStatus.Unauthorized }.6`],
    ['Http401Exists', `${ IssueScope.Http }.${ HttpStatus.Unauthorized }.7`],
    ['Http401NotExists', `${ IssueScope.Http }.${ HttpStatus.Unauthorized }.8`],
    ['Http401Blocked', `${ IssueScope.Http }.${ HttpStatus.Unauthorized }.9`],
    ['Http401Authenticated', `${ IssueScope.Http }.${ HttpStatus.Unauthorized }.10`],
    ['Http401SessionIssue', `${ IssueScope.Http }.${ HttpStatus.Unauthorized }.11`],
    ['Http403Forbidden', `${ IssueScope.Http }.${ HttpStatus.Forbidden }`],
    ['Http403AccessIssue', `${ IssueScope.Http }.${ HttpStatus.Forbidden }.1`],
    ['Http403PermissionIssue', `${ IssueScope.Http }.${ HttpStatus.Forbidden }.2`],
    ['Http404NotFound', `${ IssueScope.Http }.${ HttpStatus.NotFound }`],
    ['Http408RequestTimeout', `${ IssueScope.Http }.${ HttpStatus.RequestTimeout }`],
    ['Http409Conflict', `${ IssueScope.Http }.${ HttpStatus.Conflict }`],
    ['Http429TooManyRequests', `${ IssueScope.Http }.${ HttpStatus.TooManyRequests }`],
    ['Http500InternalServerError', `${ IssueScope.Http }.${ HttpStatus.InternalServerError }`],
    ['Http502BadGateway', `${ IssueScope.Http }.${ HttpStatus.BadGateway }`],
    ['Http503ServiceUnavailable', `${ IssueScope.Http }.${ HttpStatus.ServiceUnavailable }`],
    ['Http504GatewayTimeout', `${ IssueScope.Http }.${ HttpStatus.GatewayTimeout }`],
    ['SdkIssue', `${ IssueScope.Sdk }.0`],
    ['ConnectionIssue', `${ IssueScope.Sdk }.1`],
    ['DatabaseIssue', `${ IssueScope.Sdk }.2`],
    ['DatabaseSchemaIssue', `${ IssueScope.Sdk }.2.1`],
    ['DatabaseIndexIssue', `${ IssueScope.Sdk }.2.2`],
    ['DatabaseUniqueIssue', `${ IssueScope.Sdk }.2.3`],
    ['DatabaseQueryIssue', `${ IssueScope.Sdk }.2.4`],
    ['DatabaseTransactionIssue', `${ IssueScope.Sdk }.2.5`],
    ['StoreIssue', `${ IssueScope.Sdk }.3`],
  ])('should keep %s derived from its scope and status', (key, expected) => {
    expect(IssueCode[key]).toBe(expected)
  })

})

describe('constants', () => {

  it.each([
    ['HttpStatus', HttpStatus],
    ['IssueCode', IssueCode],
    ['IssueScope', IssueScope],
  ])('should freeze %s', (_, value) => {
    expect(Object.isFrozen(value)).toBe(true)
  })

  it('should describe the metadata symbol', () => {
    expect(ISSUE_METADATA.description).toBe('issue-metadata')
  })

})

describe(typeofIssueCode.name, () => {

  it.each(Object.values(IssueCode))('should accept the library code %s', code => {
    expect(typeofIssueCode(code)).toBe(true)
  })

  it.each(['0.0', '9.9', '10.1', ''])('should NOT accept the unknown code %j', code => {
    expect(typeofIssueCode(code)).toBe(false)
  })

})
