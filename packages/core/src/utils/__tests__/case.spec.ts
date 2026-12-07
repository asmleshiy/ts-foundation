import { describe, expect, it } from 'vitest'

import {
  toCamelCase,
  toKebabCase,
  toSnakeCase,
} from '..'

describe(toSnakeCase.name, () => {

  it.each([
    ['userId', 'user_id'],
    ['HTTPServer', 'http_server'],
    ['userID', 'user_id'],
    ['version2Beta', 'version2_beta'],
    ['getHTTPResponseCode', 'get_http_response_code'],
    ['ABCDef', 'abc_def'],
    ['aBCd', 'a_b_cd'],
    ['DB_HOST', 'db_host'],
    ['ÉcoleNationale', 'école_nationale'],
    ['caféBar', 'café_bar'],
  ])('should convert %s to %s', (value, expected) => {
    expect(toSnakeCase(value)).toBe(expected)
  })

  it.each([
    'user_id',
    '_id',
    'user__id',
    'id_',
    'v2_api',
    '',
  ])('should keep %j, already in snake_case', value => {
    expect(toSnakeCase(value)).toBe(value)
  })

})

describe(toCamelCase.name, () => {

  it.each([
    ['user_id', 'userId'],
    ['http_server', 'httpServer'],
    ['v2_api', 'v2Api'],
    ['version_2', 'version2'],
    ['a_b_c', 'aBC'],
    ['école_nationale', 'écoleNationale'],
    ['DB_HOST', 'DBHOST'],
  ])('should convert %s to %s', (value, expected) => {
    expect(toCamelCase(value)).toBe(expected)
  })

  it.each([
    'userId',
    '_id',
    'id_',
    'user__id',
    'user_-id',
    '',
  ])('should keep %j, whose underscores sit between no two letters or digits', value => {
    expect(toCamelCase(value)).toBe(value)
  })

})

describe(toKebabCase.name, () => {

  it.each([
    ['requestId', 'request-id'],
    ['userAccountId', 'user-account-id'],
    ['user_id', 'user-id'],
    ['HTTPServer', 'http-server'],
    ['_id', '-id'],
  ])('should convert %s to %s', (value, expected) => {
    expect(toKebabCase(value)).toBe(expected)
  })

})

describe('a round trip', () => {

  it('should restore a camelCase name without a run of capitals', () => {
    expect(toCamelCase(toSnakeCase('userAccountId'))).toBe('userAccountId')
  })

  it('should not restore a run of capitals', () => {
    expect(toCamelCase(toSnakeCase('userID'))).toBe('userId')
  })

})
