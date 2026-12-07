import { describe, expect, it } from 'vitest'

import {
  defineIssueCodes,
  isCodeOf,
  IssueReasonCode,
  issueReasonDecode,
} from '..'

describe(issueReasonDecode.name, () => {

  it.each([
    ['1.0', [1, 0]],
    ['2.6.3', [2, 6, 3]],
    ['3.400.2', [3, 400, 2]],
    ['3.401.11', [3, 401, 11]],
    ['3.3.1', [3, 3, 1]],
  ])('should decode %s into its numeric parts', (value, expected) => {
    expect(issueReasonDecode(value)).toEqual(expected)
  })

})

describe(isCodeOf.name, () => {

  const codes = {
    PaymentDeclined: '10.1',
    CardExpired: '10.1.1',
  } as const

  it.each(['10.1', '10.1.1'])('should accept the code %s of the set', value => {
    expect(isCodeOf(codes, value)).toBe(true)
  })

  it.each(['10.2', '2.4', '', 10.1, undefined])('should NOT accept %j', value => {
    expect(isCodeOf(codes, value)).toBe(false)
  })

})

describe(defineIssueCodes.name, () => {

  describe('when every code is valid', () => {

    it('should return the same set, frozen', () => {
      // Given: custom codes in scopes 10 and up
      const codes = {
        PaymentDeclined: '10.1',
        CardExpired: '10.1.1',
        QuotaExceeded: '42.429',
      } as const

      // When: they are defined
      const sut = defineIssueCodes(codes)

      // Then: the set is returned as is and frozen
      expect(sut).toBe(codes)
      expect(Object.isFrozen(sut)).toBe(true)
    })

  })

  describe('when a code uses a reserved scope', () => {

    it.each<IssueReasonCode>(['0.1', '2.4', '9.9.9'])('should throw a RangeError for %s', code => {
      expect(() => defineIssueCodes({ Custom: code })).toThrow(RangeError)
    })

    it('should name the code and the first free scope', () => {
      expect(() => defineIssueCodes({ Custom: '2.4' })).toThrow('Issue code Custom = \'2.4\' uses scope 2; scopes 0–9 are reserved, start custom scopes at 10')
    })

  })

  describe('when a code is not in the scope.code[.sub] format', () => {

    it.each<IssueReasonCode>(['1e1.1', '-10.1', '10.1.2.3', '0x10.1'])('should throw a RangeError for %j', code => {
      expect(() => defineIssueCodes({ Custom: code })).toThrow(RangeError)
    })

  })

  describe('when two keys share a code', () => {

    it('should throw a RangeError naming both keys', () => {
      expect(() => defineIssueCodes({
        PaymentDeclined: '10.1',
        CardDeclined: '10.1',
      })).toThrow('Issue codes PaymentDeclined and CardDeclined share the code \'10.1\'')
    })

  })

})
