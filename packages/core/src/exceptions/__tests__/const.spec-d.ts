import { describe, expectTypeOf, it } from 'vitest'

import {
  defineIssueCodes,
  FailureInstanceConstructorArgs,
  HttpStatus,
  isCodeOf,
  IssueCode,
  IssueInstanceConstructorArgs,
  IssueScope,
  TFailure,
  typeofIssueCode,
} from '..'

describe('enum-style constants', () => {

  it('should type IssueScope as the union of its values', () => {
    expectTypeOf<IssueScope>().toEqualTypeOf<1 | 2 | 3 | 4>()
  })

  it('should type IssueCode and HttpStatus as the union of their values', () => {
    expectTypeOf<'3.1'>().toExtend<IssueCode>()
    expectTypeOf<'3.3.1'>().toExtend<IssueCode>()
    expectTypeOf<'3.401'>().not.toExtend<IssueCode>()
    expectTypeOf<'3.401.11'>().not.toExtend<IssueCode>()
    expectTypeOf<'10.1'>().not.toExtend<IssueCode>()
    expectTypeOf<404>().toExtend<HttpStatus>()
    expectTypeOf<999>().not.toExtend<HttpStatus>()
  })

})

describe('shape types', () => {

  it('should accept cause in the constructor args', () => {
    expectTypeOf<IssueInstanceConstructorArgs>().toEqualTypeOf<{
      cause?: unknown
      code?: string
      http_status?: number | undefined
      message?: string
    }>()
    expectTypeOf<FailureInstanceConstructorArgs>().toEqualTypeOf<{
      args?: object | undefined
      cause?: unknown
      code?: string
      http_status?: number | undefined
      message?: string
      method?: string | undefined
      sender?: string | undefined
    }>()
  })

  it('should flatten TFailure', () => {
    expectTypeOf<TFailure>().toEqualTypeOf<{
      args: object | undefined
      code: string
      http_status: number | undefined
      message: string
      method: string | undefined
      name: string
      sender: string | undefined
    }>()
  })

})

describe('guards', () => {

  it('should narrow to the library codes', () => {
    expectTypeOf(typeofIssueCode).guards.toEqualTypeOf<IssueCode>()
  })

  it('should narrow to the codes of a custom set', () => {
    const codes = defineIssueCodes({ PaymentDeclined: '10.1', CardExpired: '10.1.1' })

    const values = ['10.1', '2.4'].filter(value => isCodeOf(codes, value))

    expectTypeOf(values).toEqualTypeOf<('10.1' | '10.1.1')[]>()
  })

  it('should keep the literal codes of a custom set', () => {
    expectTypeOf(defineIssueCodes({ PaymentDeclined: '10.1' })).toEqualTypeOf<{ readonly PaymentDeclined: '10.1' }>()
  })

  it('should reject a value outside the scope.code[.sub] format', () => {
    // @ts-expect-error -- not a code
    defineIssueCodes({ Custom: 'declined' })
    // @ts-expect-error -- no code part
    defineIssueCodes({ Custom: '10' })
    // @ts-expect-error -- empty code part
    defineIssueCodes({ Custom: '10.' })
  })

})
