import { faker } from '@faker-js/faker'
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import {
  defineIssueCodes,
  Failure,
  FailureInstance,
  FailureInstanceConstructorArgs,
  HttpStatus,
  isFailure,
  isIssue,
  Issue,
  issueArgs,
  IssueDefaults,
  NeverError,
  RejectIssue,
} from '..'
import { Checkbox } from '../../types'

const AppIssueCode = defineIssueCodes({ PaymentDeclined: '10.1' })

const PAYMENT_DECLINED: IssueDefaults = {
  code: AppIssueCode.PaymentDeclined,
  http_status: HttpStatus.PaymentRequired,
  message: 'Payment declined',
}

class PaymentDeclinedFailure extends FailureInstance {

  readonly name: string = 'PaymentDeclinedFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(PAYMENT_DECLINED, args))
  }

}

describe(NeverError, () => {

  it('should name the unreachable value', () => {
    // When: an unexpected value reaches the default branch
    const sut = new NeverError('x' as never)

    // Then:
    expect(sut).toBeInstanceOf(Error)
    expect(sut.name).toBe('NeverError')
    expect(sut.message).toBe('Unreachable statement: x')
  })

})

describe('base classes', () => {

  let message: string
  let sender: string
  let method: string
  let args: object

  beforeEach(() => {
    message = faker.lorem.sentence()
    sender = faker.word.noun()
    method = faker.word.verb()
    args = { id: faker.number.int() }
  })

  describe('happy path', () => {

    describe('when a RejectIssue is created without args', () => {

      it('should default to the Reject code, status 500 and its message', () => {
        // When:
        const sut = new RejectIssue()

        // Then:
        expect(sut).toMatchObject({
          name: 'RejectIssue',
          message: 'Operation rejected',
          code: '1.0',
          http_status: 500,
        })
      })

    })

    describe('when a FailureInstance is created', () => {

      it('should keep the code, status and message given, with the other fields', () => {
        // When:
        const sut = new FailureInstance({
          message,
          code: '2.4',
          http_status: 404,
          sender,
          method,
          args,
        })

        // Then:
        expect(sut).toMatchObject({
          name: 'FailureInstance',
          message,
          code: '2.4',
          http_status: 404,
          sender,
          method,
          args,
        })
      })

      it('should leave the fields not given undefined', () => {
        // When:
        const sut = new FailureInstance({ ...PAYMENT_DECLINED })

        // Then:
        expect(sut).toMatchObject({
          sender: undefined,
          method: undefined,
          args: undefined,
        })
      })

      it('should ignore fields it does not know', () => {
        // Given: an args object with an extra field
        const input = { ...PAYMENT_DECLINED, extra: true }

        // When:
        const sut = new FailureInstance(input)

        // Then:
        expect(sut).not.toHaveProperty('extra')
      })

    })

    describe('when serialized', () => {

      it('should keep the legacy field order of a failure', () => {
        // When:
        const sut = new FailureInstance({
          ...PAYMENT_DECLINED,
          message,
          sender,
          method,
          args,
        })

        // Then:
        expect(Object.keys(sut)).toEqual(['message', 'code', 'http_status', 'method', 'sender', 'args', 'name'])
        expect(JSON.parse(JSON.stringify(sut))).toEqual({
          message,
          code: '10.1',
          http_status: 402,
          method,
          sender,
          args,
          name: 'FailureInstance',
        })
      })

      it('should keep the legacy field order of an issue', () => {
        expect(Object.keys(new RejectIssue())).toEqual(['message', 'code', 'http_status', 'name'])
      })

    })

  })

  describe('stack and cause', () => {

    describe('when thrown', () => {

      it('should head the stack with the name and message and keep the throw site', () => {
        // When:
        const sut = new FailureInstance({ ...PAYMENT_DECLINED, message })

        // Then:
        expect(sut.stack?.split('\n')[0]).toBe(`FailureInstance: ${ message }`)
        expect(sut.stack).toContain('issue.spec.ts')
      })

    })

    describe('when a cause is given', () => {

      it('should keep the wrapped error with its stack', () => {
        // Given: an error from below
        const cause = new Error(message)

        // When: it is wrapped
        const sut = new FailureInstance({ ...PAYMENT_DECLINED, cause })

        // Then:
        expect(sut.cause).toBe(cause)
        expect(sut.cause).toHaveProperty('stack', cause.stack)
      })

      it('should NOT serialize the cause', () => {
        // Given:
        const sut = new FailureInstance({ ...PAYMENT_DECLINED, cause: new Error(message) })

        // Then:
        expect(Object.keys(sut)).not.toContain('cause')
        expect(JSON.parse(JSON.stringify(sut))).not.toHaveProperty('cause')
      })

    })

    describe('when no cause is given', () => {

      it('should have no cause', () => {
        // Then:
        expect(Object.hasOwn(new FailureInstance({ ...PAYMENT_DECLINED, cause: undefined }), 'cause')).toBe(false)
      })

    })

  })

  describe('own fields', () => {

    it('should carry no symbol-keyed field', () => {
      expect(Object.getOwnPropertySymbols(new FailureInstance({ ...PAYMENT_DECLINED }))).toEqual([])
    })

  })

  describe('hierarchy', () => {

    it.each([Failure, Issue, Error])('should make a FailureInstance an instance of %o', Class => {
      expect(new FailureInstance({ ...PAYMENT_DECLINED })).toBeInstanceOf(Class)
    })

    it.each([Issue, Error])('should make a RejectIssue an instance of %o', Class => {
      expect(new RejectIssue()).toBeInstanceOf(Class)
    })

    it('should NOT make a RejectIssue a Failure', () => {
      expect(new RejectIssue()).not.toBeInstanceOf(Failure)
    })

  })

})

describe(isIssue.name, () => {

  it.each([
    new RejectIssue(),
    new FailureInstance({ ...PAYMENT_DECLINED }),
    new PaymentDeclinedFailure(),
  ])('should accept the issue %o', value => {
    expect(isIssue(value)).toBe(true)
  })

  it('should accept an issue of another package copy, recognized by its brand', () => {
    // Given: an object carrying the brand another copy of the package puts on its prototype
    const value = Object.create({ [Symbol.for('@ts-foundation/core/issue')]: true })

    // Then:
    expect(isIssue(value)).toBe(true)
  })

  it.each([
    new Error('x'),
    { code: '1.0', message: 'Operation rejected', name: 'RejectIssue', http_status: 500 },
    null,
    undefined,
    'RejectIssue',
  ])('should NOT accept %o', value => {
    expect(isIssue(value)).toBe(false)
  })

})

describe(isFailure.name, () => {

  it.each([
    new FailureInstance({ ...PAYMENT_DECLINED }),
    new PaymentDeclinedFailure(),
  ])('should accept the failure %o', value => {
    expect(isFailure(value)).toBe(true)
  })

  it.each([
    new RejectIssue(),
    new Error('x'),
    null,
  ])('should NOT accept %o', value => {
    expect(isFailure(value)).toBe(false)
  })

})

describe(issueArgs.name, () => {

  let message: string
  let args: object

  beforeEach(() => {
    message = faker.lorem.sentence()
    args = { id: faker.number.int() }
  })

  it('should build a custom failure from its defaults', () => {
    // When:
    const sut = new PaymentDeclinedFailure()

    // Then:
    expect(sut).toMatchObject({
      name: 'PaymentDeclinedFailure',
      message: 'Payment declined',
      code: '10.1',
      http_status: 402,
    })
  })

  it('should let args override the custom defaults', () => {
    // When:
    const sut = new PaymentDeclinedFailure({ message, args })

    // Then:
    expect(sut).toMatchObject({
      message,
      code: '10.1',
      args,
    })
  })

  it.each([
    ['message', { args: {}, message: undefined }, 'Payment declined'],
    ['code', { args: {}, code: undefined }, '10.1'],
    ['http_status', { args: {}, http_status: undefined }, 402],
  ] as const)('should keep the default %s an arg leaves undefined', (field, input, expected) => {
    expect(new PaymentDeclinedFailure(input)[field]).toBe(expected)
  })

  it('should keep the defaults of a RejectIssue an arg leaves undefined', () => {
    // When:
    const sut = new RejectIssue({ cause: undefined, message: undefined })

    // Then:
    expect(sut).toMatchObject({
      message: 'Operation rejected',
      code: '1.0',
      http_status: 500,
    })
  })

})
