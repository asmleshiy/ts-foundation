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
  IssueInstance,
  NeverError,
} from '..'
import { Checkbox } from '../../types'

const AppIssueCode = defineIssueCodes({ PaymentDeclined: '10.1' })

class PaymentDeclinedFailure extends FailureInstance {

  readonly name: string = 'PaymentDeclinedFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs({
      code: AppIssueCode.PaymentDeclined,
      http_status: HttpStatus.PaymentRequired,
      message: 'Payment declined',
    }, args))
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

    describe('when created without args', () => {

      it('should default IssueInstance to the Reject code and no status', () => {
        // When:
        const sut = new IssueInstance()

        // Then:
        expect(sut).toMatchObject({
          name: 'IssueInstance',
          message: 'Operation rejected',
          code: '1.0',
          http_status: undefined,
        })
      })

      it('should default FailureInstance to the Reject code and status 500', () => {
        // When:
        const sut = new FailureInstance()

        // Then:
        expect(sut).toMatchObject({
          name: 'FailureInstance',
          message: 'Operation rejected',
          code: '1.0',
          http_status: 500,
          sender: undefined,
          method: undefined,
          args: undefined,
        })
      })

    })

    describe('when created with args', () => {

      it('should override the defaults with them', () => {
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

      it('should ignore fields it does not know', () => {
        // Given: an args object with an extra field
        const input = { message, extra: true }

        // When:
        const sut = new FailureInstance(input)

        // Then:
        expect(sut).not.toHaveProperty('extra')
      })

    })

    describe('when a field is passed as undefined next to another field', () => {

      it.each([
        ['message', { args: {}, message: undefined }, 'Operation rejected'],
        ['code', { args: {}, code: undefined }, '1.0'],
        ['http_status', { args: {}, http_status: undefined }, 500],
      ] as const)('should keep the default %s', (field, input, expected) => {
        expect(new FailureInstance(input)[field]).toBe(expected)
      })

    })

    describe('when serialized', () => {

      it('should keep the legacy field order of a failure', () => {
        // When:
        const sut = new FailureInstance({ message, sender, method, args })

        // Then:
        expect(Object.keys(sut)).toEqual(['message', 'code', 'http_status', 'method', 'sender', 'args', 'name'])
        expect(JSON.parse(JSON.stringify(sut))).toEqual({
          message,
          code: '1.0',
          http_status: 500,
          method,
          sender,
          args,
          name: 'FailureInstance',
        })
      })

      it('should keep the legacy field order of an issue', () => {
        expect(Object.keys(new IssueInstance())).toEqual(['message', 'code', 'http_status', 'name'])
      })

    })

  })

  describe('stack and cause', () => {

    describe('when thrown', () => {

      it('should head the stack with the name and message and keep the throw site', () => {
        // When:
        const sut = new FailureInstance({ message })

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
        const sut = new FailureInstance({ message: cause.message, cause })

        // Then:
        expect(sut.cause).toBe(cause)
        expect(sut.cause).toHaveProperty('stack', cause.stack)
      })

      it('should NOT serialize the cause', () => {
        // Given:
        const sut = new FailureInstance({ cause: new Error(message) })

        // Then:
        expect(Object.keys(sut)).not.toContain('cause')
        expect(JSON.parse(JSON.stringify(sut))).not.toHaveProperty('cause')
      })

    })

    describe('when no cause is given', () => {

      it('should have no cause', () => {
        // Then:
        expect(Object.hasOwn(new FailureInstance({ cause: undefined }), 'cause')).toBe(false)
      })

    })

  })

  describe('own fields', () => {

    it('should carry no symbol-keyed field', () => {
      expect(Object.getOwnPropertySymbols(new FailureInstance())).toEqual([])
    })

  })

  describe('hierarchy', () => {

    it.each([Failure, Issue, Error])('should make a FailureInstance an instance of %o', Class => {
      expect(new FailureInstance()).toBeInstanceOf(Class)
    })

    it('should NOT make an IssueInstance a Failure', () => {
      expect(new IssueInstance()).not.toBeInstanceOf(Failure)
    })

  })

})

describe(isIssue.name, () => {

  it.each([
    new IssueInstance(),
    new FailureInstance(),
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
    { code: '1.0', message: 'Operation rejected', name: 'IssueInstance', http_status: undefined },
    null,
    undefined,
    'IssueInstance',
  ])('should NOT accept %o', value => {
    expect(isIssue(value)).toBe(false)
  })

})

describe(isFailure.name, () => {

  it.each([
    new FailureInstance(),
    new PaymentDeclinedFailure(),
  ])('should accept the failure %o', value => {
    expect(isFailure(value)).toBe(true)
  })

  it.each([
    new IssueInstance(),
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

  it('should keep a default an arg leaves undefined', () => {
    // When:
    const sut = new PaymentDeclinedFailure({
      args,
      http_status: undefined,
    })

    // Then:
    expect(sut.http_status).toBe(HttpStatus.PaymentRequired)
  })

})
