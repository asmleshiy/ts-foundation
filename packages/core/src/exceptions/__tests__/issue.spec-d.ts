import { describe, expectTypeOf, it } from 'vitest'

import {
  Failure,
  FailureInstance,
  isFailure,
  isIssue,
  Issue,
  issueArgs,
  IssueCode,
  IssueDefaults,
  IssueReasonCode,
  RejectIssue,
} from '..'

describe('base classes', () => {

  it('should require at least one field when args are passed to a reject', () => {
    // @ts-expect-error -- an empty args object
    new RejectIssue({})
  })

  it('should require the code, status and message of a FailureInstance', () => {
    new FailureInstance({
      code: '10.1',
      http_status: 402,
      message: 'Payment declined',
    })
    // @ts-expect-error -- no args
    new FailureInstance()
    // @ts-expect-error -- no code
    new FailureInstance({
      http_status: 402,
      message: 'Payment declined',
    })
  })

  it('should refuse a code out of the scope.code[.sub] format', () => {
    new RejectIssue({ code: '10.1.1' })
    // @ts-expect-error -- not a code
    new RejectIssue({ code: 'declined' })
    // @ts-expect-error -- no code part
    new FailureInstance({ code: '10', http_status: 402, message: 'Payment declined' })
  })

  it('should make a direct subclass give the code, status and message', () => {
    class Bare extends Failure {

      readonly name: string = 'Bare'

      constructor () {
        // @ts-expect-error -- no code, status or message
        super({})
      }

    }

    expectTypeOf<Bare>().toExtend<Failure>()
  })

  it('should type the code and the status of every issue', () => {
    expectTypeOf<Issue['code']>().toEqualTypeOf<IssueReasonCode>()
    expectTypeOf<Issue['http_status']>().toEqualTypeOf<number>()
  })

  it('should expose the Error fields on the class type', () => {
    expectTypeOf<FailureInstance['stack']>().toEqualTypeOf<string | undefined>()
    expectTypeOf<FailureInstance['cause']>().toEqualTypeOf<unknown>()
  })

  it('should keep a failure field off a reject', () => {
    expectTypeOf<RejectIssue>().not.toHaveProperty('sender')
  })

})

describe('guards', () => {

  it('should narrow to Issue and Failure', () => {
    expectTypeOf(isIssue).guards.toEqualTypeOf<Issue>()
    expectTypeOf(isFailure).guards.toEqualTypeOf<Failure>()
  })

})

describe(issueArgs.name, () => {

  it('should take a code, a status and a message as the defaults', () => {
    expectTypeOf<IssueDefaults>().toEqualTypeOf<{
      code: IssueReasonCode
      http_status: number
      message: string
    }>()
  })

  it('should require every default', () => {
    issueArgs({
      code: IssueCode.NotFound,
      http_status: 404,
      message: 'Not found',
    })
    // @ts-expect-error -- no message
    issueArgs({
      code: IssueCode.NotFound,
      http_status: 404,
    })
  })

})
