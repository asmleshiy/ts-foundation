import { describe, expect, it } from 'vitest'

import {
  HttpStatus,
  IssueCode,
  IssueScope,
  typeofIssueCode,
} from '..'

/**
 * Codes the library stopped using: never given to another meaning, so a client's switch on one keeps its meaning.
 */
const RETIRED_CODES = [
  '1.1',
  '2.0',
  '2.1',
  '2.6.1',
  '2.6.2',
  '2.6.3',
  '3.0',
  '3.400',
  '3.400.1',
  ...Array.from({ length: 11 }, (_, index) => `3.401.${ index + 1 }`),
  '3.403.1',
  '3.403.2',
  '3.404',
  '3.408',
  '3.409',
  '3.429',
  '3.500',
  '4.0',
  '4.2.1',
  '4.2.2',
  '4.2.3',
  '4.2.4',
  '4.2.5',
]

describe('IssueCode', () => {

  it.each<[keyof typeof IssueCode, string]>([
    ['Reject', `${ IssueScope.Reject }.0`],
    ['OperationCanceled', `${ IssueScope.Reject }.2`],
    ['OperationAborted', `${ IssueScope.Reject }.3`],
    ['OperationThrottled', `${ IssueScope.Reject }.4`],
    ['OperationTimedOut', `${ IssueScope.Reject }.5`],
    ['Validation', `${ IssueScope.Common }.1.1`],
    ['NilResult', `${ IssueScope.Common }.2`],
    ['Condition', `${ IssueScope.Common }.3`],
    ['NotFound', `${ IssueScope.Common }.4`],
    ['Conflict', `${ IssueScope.Common }.5`],
    ['Empty', `${ IssueScope.Common }.6`],
    ['Runtime', `${ IssueScope.Common }.7`],
    ['Type', `${ IssueScope.Common }.7.1`],
    ['Unauthorized', `${ IssueScope.Http }.${ HttpStatus.Unauthorized }`],
    ['Forbidden', `${ IssueScope.Http }.${ HttpStatus.Forbidden }`],
    ['Upstream', `${ IssueScope.Http }.${ HttpStatus.BadGateway }`],
    ['UpstreamUnavailable', `${ IssueScope.Http }.${ HttpStatus.ServiceUnavailable }`],
    ['UpstreamTimeout', `${ IssueScope.Http }.${ HttpStatus.GatewayTimeout }`],
    ['Connection', `${ IssueScope.Sdk }.1`],
    ['Database', `${ IssueScope.Sdk }.2`],
    ['Store', `${ IssueScope.Sdk }.3`],
  ])('should keep %s derived from its scope and status', (key, expected) => {
    expect(IssueCode[key]).toBe(expected)
  })

  it.each(RETIRED_CODES)('should NOT give the retired code %s to any meaning', code => {
    expect(Object.values(IssueCode)).not.toContain(code)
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

})

describe(typeofIssueCode.name, () => {

  it.each(Object.values(IssueCode))('should accept the library code %s', code => {
    expect(typeofIssueCode(code)).toBe(true)
  })

  it.each(['0.0', '9.9', '10.1', '3.404', ''])('should NOT accept the unknown code %j', code => {
    expect(typeofIssueCode(code)).toBe(false)
  })

})
