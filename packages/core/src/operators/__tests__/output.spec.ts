import { faker } from '@faker-js/faker'
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import { Output } from '..'
import {
  ConflictFailure,
  FailureInstance,
  IssueCode,
  NotFoundFailure,
  OperationAbortedIssue,
  OperationCanceledIssue,
  RuntimeFailure,
} from '../../exceptions'

describe(Output.name, () => {

  let result: number
  let message: string

  beforeEach(() => {
    result = faker.number.int()
    message = faker.lorem.sentence()
  })

  describe('constructors', () => {

    it('should hold any result', () => {
      expect(Output.from(result).result).toBe(result)
    })

    it('should build an empty output', () => {
      expect(Output.empty()).toEqual({
        cancel: undefined,
        failure: undefined,
        result: undefined,
      })
    })

    it('should hold a failure', () => {
      // Given:
      const failure = new NotFoundFailure()

      // Then:
      expect(Output.failure(failure).failure).toBe(failure)
    })

    it('should hold a result and a failure together', () => {
      // Given:
      const failure = new ConflictFailure()

      // When:
      const sut = new Output({
        failure,
        result,
      })

      // Then:
      expect(sut.result).toBe(result)
      expect(sut.failure).toBe(failure)
    })

    it('should hold the cancel given', () => {
      // Given:
      const cancel = new OperationCanceledIssue({ message })

      // Then:
      expect(Output.canceled(cancel).cancel).toBe(cancel)
    })

    it('should hold a new OperationCanceledIssue without a cancel given', () => {
      expect(Output.canceled().cancel).toBeInstanceOf(OperationCanceledIssue)
    })

  })

  describe('getResult', () => {

    it('should read the result', () => {
      expect(Output.getResult(Output.from(result))).toBe(result)
    })

  })

  describe('wrap', () => {

    it('should take the result out of an output', () => {
      expect(Output.wrap.get(Output.from(result))).toBe(result)
    })

    it('should put a value into a new output', () => {
      expect(Output.wrap.set(result)).toEqual(Output.from(result))
    })

    it('should be frozen', () => {
      expect(Object.isFrozen(Output.wrap)).toBe(true)
    })

  })

  describe('when the output has no failure', () => {

    it('should return the output, the result and nothing', () => {
      // Given:
      const sut = Output.from(result)

      // Then:
      expect(Output.orThrowFailure(sut)).toBe(sut)
      expect(Output.resultOrThrowFailure(sut)).toBe(result)
      expect(Output.voidOrThrowFailure(sut)).toBeUndefined()
    })

    it('should return a falsy result', () => {
      expect(Output.resultOrThrowFailure(Output.from(0))).toBe(0)
    })

  })

  describe('when the output has a failure', () => {

    it.each([
      ['orThrowFailure', Output.orThrowFailure],
      ['resultOrThrowFailure', Output.resultOrThrowFailure],
      ['voidOrThrowFailure', Output.voidOrThrowFailure],
    ])('should make %s throw the same failure', (_, sut) => {
      // Given:
      const failure = new NotFoundFailure()

      // Then:
      expect(() => sut(Output.failure(failure))).toThrow(failure)
    })

    it.each([
      ['orThrowFailure', Output.orThrowFailure],
      ['resultOrThrowFailure', Output.resultOrThrowFailure],
      ['voidOrThrowFailure', Output.voidOrThrowFailure],
    ])('should make %s throw the failure of an output holding a result too', (_, sut) => {
      // Given:
      const failure = new ConflictFailure()

      // Then:
      expect(() => sut(new Output({
        failure,
        result,
      }))).toThrow(failure)
    })

  })

  describe('when the output has a cancel', () => {

    it.each([
      ['orThrowFailure', Output.orThrowFailure],
      ['resultOrThrowFailure', Output.resultOrThrowFailure],
    ])('should make %s throw the same cancel', (_, sut) => {
      // Given:
      const cancel = new OperationCanceledIssue({ message })

      // Then:
      expect(() => sut(Output.canceled(cancel))).toThrow(cancel)
    })

    it('should make voidOrThrowFailure return', () => {
      expect(Output.voidOrThrowFailure(Output.canceled())).toBeUndefined()
    })

  })

  describe('fromError', () => {

    it('should keep a canceled operation as the cancel', () => {
      // Given:
      const cancel = new OperationCanceledIssue({ message })

      // When:
      const sut = Output.fromError(cancel)

      // Then:
      expect(sut.cancel).toBe(cancel)
      expect(sut.failure).toBeUndefined()
    })

    it('should keep a canceled operation from another package copy, recognized by its code', () => {
      // Given: an issue branded by another copy of the package
      const cancel = Object.assign(
        Object.create({ [Symbol.for('@ts-foundation/core/issue')]: true }),
        { code: IssueCode.OperationCanceled },
      )

      // Then:
      expect(Output.fromError(cancel).cancel).toBe(cancel)
    })

    it('should keep a failure as the failure', () => {
      // Given:
      const failure = new NotFoundFailure()

      // Then:
      expect(Output.fromError(failure).failure).toBe(failure)
    })

    it('should convert another issue into FailureInstance, keeping it as cause', () => {
      // Given:
      const issue = new OperationAbortedIssue({ message })

      // When:
      const sut = Output.fromError(issue).failure

      // Then:
      expect(sut).toBeInstanceOf(FailureInstance)
      expect(sut).toMatchObject({
        code: IssueCode.OperationAborted,
        http_status: issue.http_status,
        message,
      })
      expect(sut?.cause).toBe(issue)
    })

    it('should convert a native error into RuntimeFailure, keeping it as cause', () => {
      // Given:
      const error = new Error(message)

      // When:
      const sut = Output.fromError(error).failure

      // Then:
      expect(sut).toBeInstanceOf(RuntimeFailure)
      expect(sut?.code).toBe(IssueCode.Runtime)
      expect(sut?.message).toBe(message)
      expect(sut?.cause).toBe(error)
    })

    it.each([
      [null, 'null'],
      [42, '42'],
      ['boom', 'boom'],
    ])('should convert the thrown value %j with the message %j', (value, expected) => {
      // When:
      const sut = Output.fromError(value).failure

      // Then:
      expect(sut?.message).toBe(expected)
      expect(sut?.cause).toBe(value)
    })

  })

})
