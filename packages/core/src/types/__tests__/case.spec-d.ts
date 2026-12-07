import { describe, expectTypeOf, it } from 'vitest'

import {
  CamelCase,
  KebabCase,
  SnakeCase,
} from '..'
import {
  toCamelCase,
  toKebabCase,
  toSnakeCase,
} from '../../utils'

type Repeat<T extends string, N extends number, TCount extends unknown[] = [], TAcc extends string = ''> =
  TCount['length'] extends N ? TAcc : Repeat<T, N, [...TCount, unknown], `${ TAcc }${ T }`>

describe('SnakeCase', () => {

  it('should compute what toSnakeCase returns', () => {
    expectTypeOf(toSnakeCase('userId')).toEqualTypeOf<'user_id'>()
    expectTypeOf(toSnakeCase('HTTPServer')).toEqualTypeOf<'http_server'>()
    expectTypeOf(toSnakeCase('userID')).toEqualTypeOf<'user_id'>()
    expectTypeOf(toSnakeCase('version2Beta')).toEqualTypeOf<'version2_beta'>()
    expectTypeOf(toSnakeCase('getHTTPResponseCode')).toEqualTypeOf<'get_http_response_code'>()
    expectTypeOf(toSnakeCase('aBCd')).toEqualTypeOf<'a_b_cd'>()
    expectTypeOf(toSnakeCase('DB_HOST')).toEqualTypeOf<'db_host'>()
    expectTypeOf(toSnakeCase('user__id')).toEqualTypeOf<'user__id'>()
    expectTypeOf(toSnakeCase('caféBar')).toEqualTypeOf<'café_bar'>()
  })

  it('should keep string as string', () => {
    expectTypeOf<SnakeCase<string>>().toEqualTypeOf<string>()
  })

  it('should compute a long literal', () => {
    expectTypeOf<SnakeCase<Repeat<'aB', 300>>>().toEqualTypeOf<Repeat<'a_b', 300>>()
  })

})

describe('CamelCase', () => {

  it('should compute what toCamelCase returns', () => {
    expectTypeOf(toCamelCase('user_id')).toEqualTypeOf<'userId'>()
    expectTypeOf(toCamelCase('v2_api')).toEqualTypeOf<'v2Api'>()
    expectTypeOf(toCamelCase('a_b_c')).toEqualTypeOf<'aBC'>()
    expectTypeOf(toCamelCase('_id')).toEqualTypeOf<'_id'>()
    expectTypeOf(toCamelCase('id_')).toEqualTypeOf<'id_'>()
    expectTypeOf(toCamelCase('user__id')).toEqualTypeOf<'user__id'>()
    expectTypeOf(toCamelCase('DB_HOST')).toEqualTypeOf<'DBHOST'>()
  })

  it('should keep string as string', () => {
    expectTypeOf<CamelCase<string>>().toEqualTypeOf<string>()
  })

  it('should compute a long literal', () => {
    expectTypeOf<CamelCase<Repeat<'a_b', 300>>>().toEqualTypeOf<Repeat<'aB', 300>>()
  })

})

describe('KebabCase', () => {

  it('should compute what toKebabCase returns', () => {
    expectTypeOf(toKebabCase('requestId')).toEqualTypeOf<'request-id'>()
    expectTypeOf(toKebabCase('user_id')).toEqualTypeOf<'user-id'>()
    expectTypeOf(toKebabCase('userAccountId')).toEqualTypeOf<'user-account-id'>()
    expectTypeOf(toKebabCase('_id')).toEqualTypeOf<'-id'>()
  })

  it('should keep string as string', () => {
    expectTypeOf<KebabCase<string>>().toEqualTypeOf<string>()
  })

})
