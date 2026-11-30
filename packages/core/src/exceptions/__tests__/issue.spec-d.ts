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
  IssueInstance,
} from '..'

describe('base classes', () => {

  it('should require at least one field when args are passed', () => {
    // @ts-expect-error -- an empty args object
    new FailureInstance({})
  })

  it('should expose the Error fields on the class type', () => {
    expectTypeOf<FailureInstance['stack']>().toEqualTypeOf<string | undefined>()
    expectTypeOf<FailureInstance['cause']>().toEqualTypeOf<unknown>()
  })

  it('should keep a failure field off an issue', () => {
    expectTypeOf<IssueInstance>().not.toHaveProperty('sender')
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
      code: string
      http_status: number | undefined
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
