import { faker } from '@faker-js/faker'
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import { Output } from '..'
import {
  FailureInstance,
  IssueCode,
  NotFoundFailure,
  OperationAbortedIssue,
  OperationCanceledIssue,
} from '../../exceptions'

describe(Output.name, () => {

  let result: number
  let message: string

  beforeEach(() => {
    result = faker.number.int()
    message = faker.lorem.sentence()
  })

  describe('constructors', () => {

    it('should hold neither result nor failure when built without args', () => {
      expect(new Output()).toEqual({ result: undefined, failure: undefined })
    })

    it('should hold any result', () => {
      expect(Output.from(result).result).toBe(result)
    })

    it('should build an empty output', () => {
      expect(Output.empty()).toEqual({ result: undefined, failure: undefined })
    })

    it('should hold a failure', () => {
      // Given:
      const failure = new NotFoundFailure()

      // Then:
      expect(Output.failure(failure).failure).toBe(failure)
    })

  })

  describe('getters', () => {

    it('should read the result and the failure', () => {
      // Given:
      const failure = new NotFoundFailure()

      // Then:
      expect(Output.getResult(Output.from(result))).toBe(result)
      expect(Output.getFailure(Output.failure(failure))).toBe(failure)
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

    it('should return the output, the result, nothing and an empty output', () => {
      // Given:
      const sut = Output.from(result)

      // Then:
      expect(Output.orThrowFailure(sut)).toBe(sut)
      expect(Output.resultOrThrowFailure(sut)).toBe(result)
      expect(Output.voidOrThrowFailure(sut)).toBeUndefined()
      expect(Output.emptyOrThrowFailure(sut)).toEqual(Output.empty())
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
      ['emptyOrThrowFailure', Output.emptyOrThrowFailure],
    ])('should make %s throw the same failure', (_, sut) => {
      // Given:
      const failure = new NotFoundFailure()

      // Then:
      expect(() => sut(Output.failure(failure))).toThrow(failure)
    })

  })

  describe('fromError', () => {

    it('should return an empty output for a canceled operation', () => {
      expect(Output.fromError(new OperationCanceledIssue())).toEqual(Output.empty())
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

    it('should convert a native error into FailureInstance, keeping it as cause', () => {
      // Given:
      const error = new Error(message)

      // When:
      const sut = Output.fromError(error).failure

      // Then:
      expect(sut).toBeInstanceOf(FailureInstance)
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

  describe('fromErrorAsync', () => {

    it('should resolve to the same conversion as fromError', async () => {
      // Given:
      const failure = new NotFoundFailure()

      // When:
      const sut = await Output.fromErrorAsync(failure)

      // Then:
      expect(sut.failure).toBe(failure)
    })

  })

})
