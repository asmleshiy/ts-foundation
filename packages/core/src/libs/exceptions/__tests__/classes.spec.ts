import { faker } from '@faker-js/faker'
import { describe, expect, it } from 'vitest'

import {
  CommonFailure,
  ConditionFailure,
  ConnectionFailure,
  DatabaseFailure,
  DatabaseQueryFailure,
  EmptyArrayFailure,
  EmptyFailure,
  FailureInstance,
  Http400BadRequestFailure,
  Http400ValidationFailure,
  Http401ApiKeyFailure,
  Http401UnauthorizedFailure,
  Http403ForbiddenFailure,
  Http404NotFoundFailure,
  Http408RequestTimeoutFailure,
  Http500InternalServerErrorFailure,
  HTTP_STATUS,
  HttpFailure,
  ISSUE_CODE,
  IssueInstance,
  NilResultFailure,
  OperationAbortedIssue,
  OperationCanceledIssue,
  OperationFailedIssue,
  OperationThrottledIssue,
  RejectIssue,
  SdkFailure,
  typeofIssueCode,
} from '..'

describe('exception classes', () => {

  it.each([
    { Issue: RejectIssue, Parent: IssueInstance, message: 'RejectIssue', http_status: HTTP_STATUS.InternalServerError },
    { Issue: OperationFailedIssue, Parent: RejectIssue, message: 'OperationFailed', http_status: HTTP_STATUS.BadRequest },
    { Issue: OperationCanceledIssue, Parent: RejectIssue, message: 'OperationCanceled', http_status: HTTP_STATUS.BadRequest },
    { Issue: OperationAbortedIssue, Parent: RejectIssue, message: 'OperationAborted', http_status: HTTP_STATUS.BadRequest },
    { Issue: OperationThrottledIssue, Parent: RejectIssue, message: 'OperationThrottled', http_status: HTTP_STATUS.TooManyRequests },
  ])('should build $Issue.name with its code, message and status', ({ Issue, Parent, message, http_status }) => {
    const sut = new Issue()

    expect(sut).toBeInstanceOf(Parent)
    expect(sut).toBeInstanceOf(Error)
    expect(sut).toMatchObject({
      name: Issue.name,
      message,
      code: ISSUE_CODE[message as keyof typeof ISSUE_CODE],
      http_status,
    })
  })

  it.each([
    { Failure: CommonFailure, Parent: FailureInstance, message: 'CommonIssue', http_status: HTTP_STATUS.InternalServerError },
    { Failure: NilResultFailure, Parent: CommonFailure, message: 'NilResult', http_status: HTTP_STATUS.InternalServerError },
    { Failure: ConditionFailure, Parent: CommonFailure, message: 'ConditionIssue', http_status: HTTP_STATUS.InternalServerError },
    { Failure: EmptyFailure, Parent: CommonFailure, message: 'Empty', http_status: HTTP_STATUS.InternalServerError },
    { Failure: EmptyArrayFailure, Parent: CommonFailure, message: 'EmptyArray', http_status: HTTP_STATUS.InternalServerError },
    { Failure: HttpFailure, Parent: FailureInstance, message: 'HttpIssue', http_status: HTTP_STATUS.InternalServerError },
    { Failure: Http400BadRequestFailure, Parent: HttpFailure, message: 'Http400BadRequest', http_status: HTTP_STATUS.BadRequest },
    { Failure: Http400ValidationFailure, Parent: Http400BadRequestFailure, message: 'Http400ValidationIssue', http_status: HTTP_STATUS.BadRequest },
    { Failure: Http401UnauthorizedFailure, Parent: HttpFailure, message: 'Http401Unauthorized', http_status: HTTP_STATUS.Unauthorized },
    { Failure: Http401ApiKeyFailure, Parent: Http401UnauthorizedFailure, message: 'Http401ApiKeyIssue', http_status: HTTP_STATUS.Unauthorized },
    { Failure: Http403ForbiddenFailure, Parent: HttpFailure, message: 'Http403Forbidden', http_status: HTTP_STATUS.Forbidden },
    { Failure: Http404NotFoundFailure, Parent: HttpFailure, message: 'Http404NotFound', http_status: HTTP_STATUS.NotFound },
    { Failure: Http408RequestTimeoutFailure, Parent: HttpFailure, message: 'Http408RequestTimeout', http_status: HTTP_STATUS.RequestTimeout },
    { Failure: Http500InternalServerErrorFailure, Parent: HttpFailure, message: 'Http500InternalServerError', http_status: HTTP_STATUS.InternalServerError },
    { Failure: SdkFailure, Parent: FailureInstance, message: 'SdkIssue', http_status: HTTP_STATUS.InternalServerError },
    { Failure: ConnectionFailure, Parent: SdkFailure, message: 'ConnectionIssue', http_status: HTTP_STATUS.InternalServerError },
    { Failure: DatabaseFailure, Parent: SdkFailure, message: 'DatabaseIssue', http_status: HTTP_STATUS.InternalServerError },
    { Failure: DatabaseQueryFailure, Parent: DatabaseFailure, message: 'DatabaseQueryIssue', http_status: HTTP_STATUS.InternalServerError },
  ])('should build $Failure.name with its code, message and status', ({ Failure, Parent, message, http_status }) => {
    const sut = new Failure()

    expect(sut).toBeInstanceOf(Parent)
    expect(sut).toBeInstanceOf(Error)
    expect(sut).toMatchObject({
      name: Failure.name,
      message,
      code: ISSUE_CODE[message as keyof typeof ISSUE_CODE],
      http_status,
      sender: undefined,
      method: undefined,
      args: undefined,
    })
  })

  describe('when constructor args are provided', () => {

    it('should override the defaults with them', () => {
      // Given: custom failure details
      const args = {
        args: { id: faker.string.uuid() },
        http_status: HTTP_STATUS.IAmATeapot,
        message: faker.lorem.sentence(),
        method: faker.word.verb(),
        sender: faker.word.noun(),
      }

      // When: a failure is built with them
      const sut = new Http404NotFoundFailure(args)

      // Then: every provided field wins over the class defaults
      expect(sut).toMatchObject({
        ...args,
        name: Http404NotFoundFailure.name,
        code: ISSUE_CODE.Http404NotFound,
      })
    })

    it('should keep the class name', () => {
      // Given: a failure built with a custom message
      const sut = new CommonFailure({ message: faker.lorem.sentence() })

      // Then: name stays bound to the class
      expect(sut.name).toBe(CommonFailure.name)
    })

  })

})

describe(typeofIssueCode.name, () => {

  it.each(Object.values(ISSUE_CODE))('should accept the known code %s', code => {
    expect(typeofIssueCode(code)).toBe(true)
  })

  it.each(['0.0', '9.9', ''])('should NOT accept the unknown code %j', code => {
    expect(typeofIssueCode(code)).toBe(false)
  })

})
