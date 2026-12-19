import { faker } from '@faker-js/faker'
import {
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  BulkFailure,
  ConditionFailure,
  ConflictFailure,
  ConnectionFailure,
  DatabaseFailure,
  EmptyFailure,
  FailureInstance,
  ForbiddenFailure,
  HttpStatus,
  isBulkFailure,
  isFailure,
  isIssue,
  Issue,
  IssueCode,
  NilResultFailure,
  NotFoundFailure,
  OperationAbortedIssue,
  OperationCanceledIssue,
  OperationThrottledIssue,
  OperationTimedOutIssue,
  RejectIssue,
  RuntimeFailure,
  StoreFailure,
  TypeFailure,
  UnauthorizedFailure,
  UpstreamFailure,
  UpstreamTimeoutFailure,
  UpstreamUnavailableFailure,
  ValidationFailure,
} from '..'

const REJECT_ISSUES = [
  {
    Class: RejectIssue,
    Parent: Issue,
    http_status: HttpStatus.InternalServerError,
    key: 'Reject',
    message: 'Operation rejected',
  },
  {
    Class: OperationCanceledIssue,
    Parent: RejectIssue,
    http_status: HttpStatus.ServiceUnavailable,
    key: 'OperationCanceled',
    message: 'Operation canceled',
  },
  {
    Class: OperationAbortedIssue,
    Parent: RejectIssue,
    http_status: HttpStatus.Conflict,
    key: 'OperationAborted',
    message: 'Operation aborted',
  },
  {
    Class: OperationThrottledIssue,
    Parent: RejectIssue,
    http_status: HttpStatus.TooManyRequests,
    key: 'OperationThrottled',
    message: 'Operation throttled',
  },
  {
    Class: OperationTimedOutIssue,
    Parent: RejectIssue,
    http_status: HttpStatus.GatewayTimeout,
    key: 'OperationTimedOut',
    message: 'Operation timed out',
  },
] as const

const FAILURES = [
  {
    Class: ValidationFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.BadRequest,
    key: 'Validation',
    message: 'Validation failed',
  },
  {
    Class: BulkFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.InternalServerError,
    key: 'Bulk',
    message: 'Bulk failed',
  },
  {
    Class: NilResultFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.InternalServerError,
    key: 'NilResult',
    message: 'Nil result',
  },
  {
    Class: ConditionFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.InternalServerError,
    key: 'Condition',
    message: 'Condition not met',
  },
  {
    Class: NotFoundFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.NotFound,
    key: 'NotFound',
    message: 'Not found',
  },
  {
    Class: ConflictFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.Conflict,
    key: 'Conflict',
    message: 'Conflict',
  },
  {
    Class: EmptyFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.InternalServerError,
    key: 'Empty',
    message: 'Empty value',
  },
  {
    Class: RuntimeFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.InternalServerError,
    key: 'Runtime',
    message: 'Runtime failure',
  },
  {
    Class: TypeFailure,
    Parent: RuntimeFailure,
    http_status: HttpStatus.InternalServerError,
    key: 'Type',
    message: 'Type mismatch',
  },
  {
    Class: UnauthorizedFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.Unauthorized,
    key: 'Unauthorized',
    message: 'Unauthorized',
  },
  {
    Class: ForbiddenFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.Forbidden,
    key: 'Forbidden',
    message: 'Forbidden',
  },
  {
    Class: UpstreamFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.BadGateway,
    key: 'Upstream',
    message: 'Upstream failed',
  },
  {
    Class: UpstreamUnavailableFailure,
    Parent: UpstreamFailure,
    http_status: HttpStatus.ServiceUnavailable,
    key: 'UpstreamUnavailable',
    message: 'Upstream unavailable',
  },
  {
    Class: UpstreamTimeoutFailure,
    Parent: UpstreamFailure,
    http_status: HttpStatus.GatewayTimeout,
    key: 'UpstreamTimeout',
    message: 'Upstream timed out',
  },
  {
    Class: ConnectionFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.ServiceUnavailable,
    key: 'Connection',
    message: 'Connection failed',
  },
  {
    Class: DatabaseFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.InternalServerError,
    key: 'Database',
    message: 'Database failure',
  },
  {
    Class: StoreFailure,
    Parent: FailureInstance,
    http_status: HttpStatus.InternalServerError,
    key: 'Store',
    message: 'Store failure',
  },
] as const

describe('exception classes', () => {

  it.each(REJECT_ISSUES)('should build $Class.name with its code, message and status', ({ Class, Parent, http_status, key, message }) => {
    const sut = new Class()

    expect(Object.getPrototypeOf(Class)).toBe(Parent)
    expect(sut).toMatchObject({
      name: Class.name,
      message,
      code: IssueCode[key],
      http_status,
    })
    expect(isIssue(sut)).toBe(true)
    expect(isFailure(sut)).toBe(false)
  })

  it.each(FAILURES)('should build $Class.name with its code, message and status', ({ Class, Parent, http_status, key, message }) => {
    const sut: unknown = Reflect.construct(Class, [])

    expect(Object.getPrototypeOf(Class)).toBe(Parent)
    expect(sut).toMatchObject({
      name: Class.name,
      message,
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

  describe('BulkFailure', () => {

    it('should give the failed entries of its args', () => {
      // Given:
      const failed = [{ index: faker.number.int({ max: 99 }), issue: new NotFoundFailure() }]

      // When:
      const sut = new BulkFailure({ args: { failed } })

      // Then:
      expect(sut.failed).toBe(failed)
    })

    it('should give no failed entries without args', () => {
      expect(new BulkFailure().failed).toEqual([])
    })

    describe('of', () => {

      it('should list the results given an issue, by index, with the failure\'s own fields', () => {
        // Given:
        const issue = new ValidationFailure()
        const cause = new Error(faker.lorem.sentence())
        const results = [{ ok: true }, { ok: false }, { ok: true }, { ok: false }]

        // When:
        const sut = BulkFailure.of({
          cause,
          issueOf: ({ ok }) => ok ? undefined : issue,
          message: faker.lorem.sentence(),
          results,
          sender: faker.word.noun(),
        })

        // Then:
        expect(sut).toBeInstanceOf(BulkFailure)
        expect(sut?.failed).toEqual([{ index: 1, issue }, { index: 3, issue }])
        expect(sut?.cause).toBe(cause)
      })

      it('should hand issueOf each result with its index', () => {
        // Given:
        const results = faker.helpers.multiple(() => faker.lorem.word(), { count: 3 })
        const issueOf = vi.fn(() => undefined)

        // When:
        BulkFailure.of({ issueOf, results })

        // Then:
        expect(issueOf.mock.calls).toEqual(results.map((result, index) => [result, index]))
      })

      it('should give undefined when every result was taken', () => {
        expect(BulkFailure.of({ issueOf: () => undefined, results: [1, 2] })).toBeUndefined()
      })

    })

    describe('isBulkFailure', () => {

      it.each([
        ['a BulkFailure', new BulkFailure(), true],
        ['another failure', new NotFoundFailure(), false],
        ['an error', new Error(), false],
        ['undefined', undefined, false],
      ])('should tell %s', (_, value, expected) => {
        expect(isBulkFailure(value)).toBe(expected)
      })

    })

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

      // When: a failure two levels below FailureInstance is built with them
      const sut = new UpstreamTimeoutFailure(args)

      // Then: every provided field wins over the class defaults
      expect(sut).toMatchObject({
        ...args,
        name: 'UpstreamTimeoutFailure',
        code: IssueCode.UpstreamTimeout,
      })
    })

    it('should keep the class name', () => {
      // Given: a failure built with a custom message
      const sut = new NotFoundFailure({ message: faker.lorem.sentence() })

      // Then: name stays bound to the class
      expect(sut.name).toBe('NotFoundFailure')
    })

    it('should pass a cause through the whole chain', () => {
      // Given: an error from below
      const cause = new Error(faker.lorem.sentence())

      // When: it is wrapped by a deep class
      const sut = new TypeFailure({ cause })

      // Then:
      expect(sut.cause).toBe(cause)
      expect(sut.message).toBe('Type mismatch')
    })

  })

})
