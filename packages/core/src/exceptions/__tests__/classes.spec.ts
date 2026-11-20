import { faker } from '@faker-js/faker'
import { describe, expect, it } from 'vitest'

import {
  CommonFailure,
  ConditionFailure,
  ConnectionFailure,
  DatabaseFailure,
  DatabaseIndexFailure,
  DatabaseQueryFailure,
  DatabaseSchemaFailure,
  DatabaseTransactionFailure,
  DatabaseUniqueFailure,
  EmptyArrayFailure,
  EmptyFailure,
  EmptyObjectFailure,
  EmptyStringFailure,
  ExistsFailure,
  FailureInstance,
  Http400BadRequestFailure,
  Http400ValidationFailure,
  Http401ApiKeyFailure,
  Http401AuthenticatedFailure,
  Http401BasicFailure,
  Http401BearerFailure,
  Http401BlockedFailure,
  Http401ExistsFailure,
  Http401InvalidCredentialsFailure,
  Http401NotExistsFailure,
  Http401OAuthFailure,
  Http401SessionIssue,
  Http401TokenFailure,
  Http401UnauthorizedFailure,
  Http403AccessFailure,
  Http403ForbiddenFailure,
  Http403PermissionFailure,
  Http404NotFoundFailure,
  Http408RequestTimeoutFailure,
  Http409ConflictFailure,
  Http429TooManyRequestsFailure,
  Http500InternalServerErrorFailure,
  Http502BadGatewayFailure,
  Http503ServiceUnavailableFailure,
  Http504GatewayTimeoutFailure,
  HttpFailure,
  HttpStatus,
  InvalidFailure,
  isFailure,
  isIssue,
  IssueCode,
  IssueInstance,
  NilResultFailure,
  NotFoundFailure,
  OperationAbortedIssue,
  OperationCanceledIssue,
  OperationFailedIssue,
  OperationThrottledIssue,
  OperationTimedOutIssue,
  RejectIssue,
  RuntimeFailure,
  SdkFailure,
  StoreFailure,
  TypeFailure,
  ValidationFailure,
} from '..'

const REJECT_ISSUES = [
  { Class: RejectIssue, Parent: IssueInstance, key: 'RejectIssue', http_status: HttpStatus.InternalServerError },
  { Class: OperationFailedIssue, Parent: RejectIssue, key: 'OperationFailed', http_status: HttpStatus.BadRequest },
  { Class: OperationCanceledIssue, Parent: RejectIssue, key: 'OperationCanceled', http_status: HttpStatus.BadRequest },
  { Class: OperationAbortedIssue, Parent: RejectIssue, key: 'OperationAborted', http_status: HttpStatus.BadRequest },
  { Class: OperationThrottledIssue, Parent: RejectIssue, key: 'OperationThrottled', http_status: HttpStatus.TooManyRequests },
  { Class: OperationTimedOutIssue, Parent: RejectIssue, key: 'OperationTimedOut', http_status: HttpStatus.GatewayTimeout },
] as const

const FAILURES = [
  { Class: CommonFailure, Parent: FailureInstance, key: 'CommonIssue', http_status: HttpStatus.InternalServerError },
  { Class: InvalidFailure, Parent: CommonFailure, key: 'Invalid', http_status: HttpStatus.InternalServerError },
  { Class: ValidationFailure, Parent: InvalidFailure, key: 'Validation', http_status: HttpStatus.InternalServerError },
  { Class: NilResultFailure, Parent: CommonFailure, key: 'NilResult', http_status: HttpStatus.InternalServerError },
  { Class: ConditionFailure, Parent: CommonFailure, key: 'ConditionIssue', http_status: HttpStatus.InternalServerError },
  { Class: NotFoundFailure, Parent: CommonFailure, key: 'NotFound', http_status: HttpStatus.InternalServerError },
  { Class: ExistsFailure, Parent: CommonFailure, key: 'Exists', http_status: HttpStatus.InternalServerError },
  { Class: EmptyFailure, Parent: CommonFailure, key: 'Empty', http_status: HttpStatus.InternalServerError },
  { Class: EmptyStringFailure, Parent: CommonFailure, key: 'EmptyString', http_status: HttpStatus.InternalServerError },
  { Class: EmptyArrayFailure, Parent: CommonFailure, key: 'EmptyArray', http_status: HttpStatus.InternalServerError },
  { Class: EmptyObjectFailure, Parent: CommonFailure, key: 'EmptyObject', http_status: HttpStatus.InternalServerError },
  { Class: RuntimeFailure, Parent: CommonFailure, key: 'RuntimeIssue', http_status: HttpStatus.InternalServerError },
  { Class: TypeFailure, Parent: RuntimeFailure, key: 'TypeIssue', http_status: HttpStatus.InternalServerError },
  { Class: HttpFailure, Parent: FailureInstance, key: 'HttpIssue', http_status: HttpStatus.InternalServerError },
  { Class: Http400BadRequestFailure, Parent: HttpFailure, key: 'Http400BadRequest', http_status: HttpStatus.BadRequest },
  { Class: Http400ValidationFailure, Parent: Http400BadRequestFailure, key: 'Http400ValidationIssue', http_status: HttpStatus.BadRequest },
  { Class: Http401UnauthorizedFailure, Parent: HttpFailure, key: 'Http401Unauthorized', http_status: HttpStatus.Unauthorized },
  { Class: Http401ApiKeyFailure, Parent: Http401UnauthorizedFailure, key: 'Http401ApiKeyIssue', http_status: HttpStatus.Unauthorized },
  { Class: Http401OAuthFailure, Parent: Http401UnauthorizedFailure, key: 'Http401OAuthIssue', http_status: HttpStatus.Unauthorized },
  { Class: Http401BearerFailure, Parent: Http401UnauthorizedFailure, key: 'Http401BearerIssue', http_status: HttpStatus.Unauthorized },
  { Class: Http401BasicFailure, Parent: Http401UnauthorizedFailure, key: 'Http401BasicIssue', http_status: HttpStatus.Unauthorized },
  { Class: Http401TokenFailure, Parent: Http401UnauthorizedFailure, key: 'Http401TokenIssue', http_status: HttpStatus.Unauthorized },
  { Class: Http401InvalidCredentialsFailure, Parent: Http401UnauthorizedFailure, key: 'Http401InvalidCredentials', http_status: HttpStatus.Unauthorized },
  { Class: Http401ExistsFailure, Parent: Http401UnauthorizedFailure, key: 'Http401Exists', http_status: HttpStatus.Unauthorized },
  { Class: Http401NotExistsFailure, Parent: Http401UnauthorizedFailure, key: 'Http401NotExists', http_status: HttpStatus.Unauthorized },
  { Class: Http401BlockedFailure, Parent: Http401UnauthorizedFailure, key: 'Http401Blocked', http_status: HttpStatus.Unauthorized },
  { Class: Http401AuthenticatedFailure, Parent: Http401UnauthorizedFailure, key: 'Http401Authenticated', http_status: HttpStatus.Unauthorized },
  { Class: Http401SessionIssue, Parent: Http401UnauthorizedFailure, key: 'Http401SessionIssue', http_status: HttpStatus.Unauthorized },
  { Class: Http403ForbiddenFailure, Parent: HttpFailure, key: 'Http403Forbidden', http_status: HttpStatus.Forbidden },
  { Class: Http403AccessFailure, Parent: Http403ForbiddenFailure, key: 'Http403AccessIssue', http_status: HttpStatus.Forbidden },
  { Class: Http403PermissionFailure, Parent: Http403ForbiddenFailure, key: 'Http403PermissionIssue', http_status: HttpStatus.Forbidden },
  { Class: Http404NotFoundFailure, Parent: HttpFailure, key: 'Http404NotFound', http_status: HttpStatus.NotFound },
  { Class: Http408RequestTimeoutFailure, Parent: HttpFailure, key: 'Http408RequestTimeout', http_status: HttpStatus.RequestTimeout },
  { Class: Http409ConflictFailure, Parent: HttpFailure, key: 'Http409Conflict', http_status: HttpStatus.Conflict },
  { Class: Http429TooManyRequestsFailure, Parent: HttpFailure, key: 'Http429TooManyRequests', http_status: HttpStatus.TooManyRequests },
  { Class: Http500InternalServerErrorFailure, Parent: HttpFailure, key: 'Http500InternalServerError', http_status: HttpStatus.InternalServerError },
  { Class: Http502BadGatewayFailure, Parent: HttpFailure, key: 'Http502BadGateway', http_status: HttpStatus.BadGateway },
  { Class: Http503ServiceUnavailableFailure, Parent: HttpFailure, key: 'Http503ServiceUnavailable', http_status: HttpStatus.ServiceUnavailable },
  { Class: Http504GatewayTimeoutFailure, Parent: HttpFailure, key: 'Http504GatewayTimeout', http_status: HttpStatus.GatewayTimeout },
  { Class: SdkFailure, Parent: FailureInstance, key: 'SdkIssue', http_status: HttpStatus.InternalServerError },
  { Class: ConnectionFailure, Parent: SdkFailure, key: 'ConnectionIssue', http_status: HttpStatus.InternalServerError },
  { Class: DatabaseFailure, Parent: SdkFailure, key: 'DatabaseIssue', http_status: HttpStatus.InternalServerError },
  { Class: DatabaseSchemaFailure, Parent: DatabaseFailure, key: 'DatabaseSchemaIssue', http_status: HttpStatus.InternalServerError },
  { Class: DatabaseIndexFailure, Parent: DatabaseFailure, key: 'DatabaseIndexIssue', http_status: HttpStatus.InternalServerError },
  { Class: DatabaseUniqueFailure, Parent: DatabaseFailure, key: 'DatabaseUniqueIssue', http_status: HttpStatus.InternalServerError },
  { Class: DatabaseQueryFailure, Parent: DatabaseFailure, key: 'DatabaseQueryIssue', http_status: HttpStatus.InternalServerError },
  { Class: DatabaseTransactionFailure, Parent: DatabaseFailure, key: 'DatabaseTransactionIssue', http_status: HttpStatus.InternalServerError },
  { Class: StoreFailure, Parent: SdkFailure, key: 'StoreIssue', http_status: HttpStatus.InternalServerError },
] as const

describe('exception classes', () => {

  it.each(REJECT_ISSUES)('should build $Class.name with its code, message and status', ({ Class, Parent, key, http_status }) => {
    const sut = new Class()

    expect(Object.getPrototypeOf(Class)).toBe(Parent)
    expect(sut).toMatchObject({
      name: Class.name,
      message: key,
      code: IssueCode[key],
      http_status,
    })
    expect(isIssue(sut)).toBe(true)
    expect(isFailure(sut)).toBe(false)
  })

  it.each(FAILURES)('should build $Class.name with its code, message and status', ({ Class, Parent, key, http_status }) => {
    const sut: unknown = Reflect.construct(Class, [])

    expect(Object.getPrototypeOf(Class)).toBe(Parent)
    expect(sut).toMatchObject({
      name: Class.name,
      message: key,
      code: IssueCode[key],
      http_status,
      sender: undefined,
      method: undefined,
      args: undefined,
    })
    expect(isFailure(sut)).toBe(true)
  })

  it('should give every library code exactly one concrete class', () => {
    // Given: the codes the classes use
    const keys = [...REJECT_ISSUES, ...FAILURES].map(({ key }) => key)

    // Then: each code is used once, and none is left without a class
    expect(keys).toHaveLength(Object.keys(IssueCode).length)
    expect(keys).toEqual(expect.arrayContaining(Object.keys(IssueCode)))
  })

  describe('ValidationFailure', () => {

    it('should give the issues of its args', () => {
      // Given:
      const issues = [{
        code: 'custom',
        message: faker.lorem.sentence(),
        path: faker.lorem.word(),
      }]

      // When:
      const sut = new ValidationFailure({ args: { issues } })

      // Then:
      expect(sut.issues).toBe(issues)
    })

    it('should give no issues without args', () => {
      expect(new ValidationFailure().issues).toEqual([])
    })

  })

  describe('when constructor args are provided', () => {

    it('should override the defaults with them', () => {
      // Given: custom failure details
      const args = {
        args: { id: faker.string.uuid() },
        http_status: HttpStatus.IAmATeapot,
        message: faker.lorem.sentence(),
        method: faker.word.verb(),
        sender: faker.word.noun(),
      }

      // When: a failure three levels below FailureInstance is built with them
      const sut = new Http401SessionIssue(args)

      // Then: every provided field wins over the class defaults
      expect(sut).toMatchObject({
        ...args,
        name: 'Http401SessionIssue',
        code: IssueCode.Http401SessionIssue,
      })
    })

    it('should keep the class name', () => {
      // Given: a failure built with a custom message
      const sut = new CommonFailure({ message: faker.lorem.sentence() })

      // Then: name stays bound to the class
      expect(sut.name).toBe('CommonFailure')
    })

    it('should pass a cause through the whole chain', () => {
      // Given: an error from below
      const cause = new Error(faker.lorem.sentence())

      // When: it is wrapped by a deep class
      const sut = new DatabaseUniqueFailure({ cause })

      // Then:
      expect(sut.cause).toBe(cause)
      expect(sut.message).toBe('DatabaseUniqueIssue')
    })

  })

})
