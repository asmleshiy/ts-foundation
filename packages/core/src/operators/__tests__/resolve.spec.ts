import { faker } from '@faker-js/faker'
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import { Resolve } from '..'
import {
  FailureInstance,
  IssueCode,
  NotFoundFailure,
  OperationAbortedIssue,
  OperationCanceledIssue,
} from '../../exceptions'

describe(Resolve.name, () => {

  let message: string

  beforeEach(() => {
    message = faker.lorem.sentence()
  })

  describe('asVoid', () => {

    it('should drop the result', () => {
      expect(Resolve.asVoid()).toBeUndefined()
    })

  })

  describe('toIssue', () => {

    describe('when given an issue', () => {

      it.each([
        new OperationAbortedIssue(),
        new OperationCanceledIssue(),
        new NotFoundFailure(),
      ])('should return %o as is', issue => {
        expect(Resolve.toIssue(issue)).toBe(issue)
      })

    })

    describe('when given a native error', () => {

      it('should wrap it into a FailureInstance that keeps it as cause', () => {
        // Given:
        const error = new Error(message)

        // When:
        const sut = Resolve.toIssue(error)

        // Then:
        expect(sut).toBeInstanceOf(FailureInstance)
        expect(sut.message).toBe(message)
        expect(sut.cause).toBe(error)
      })

    })

    describe('when given a value that is not an Error', () => {

      it.each([
        [null, 'null'],
        [undefined, 'undefined'],
        [42, '42'],
        ['boom', 'boom'],
        [{ message: 'plain' }, 'plain'],
      ])('should wrap %j with the message %j', (value, expected) => {
        // When:
        const sut = Resolve.toIssue(value)

        // Then:
        expect(sut).toBeInstanceOf(FailureInstance)
        expect(sut.message).toBe(expected)
        expect(sut.cause).toBe(value)
      })

    })

  })

  describe('throwIssue', () => {

    it('should throw the converted issue', () => {
      expect(() => Resolve.throwIssue(new Error(message))).toThrow(FailureInstance)
    })

  })

  describe('canceledOrThrow', () => {

    it('should swallow a canceled operation', () => {
      expect(Resolve.canceledOrThrow(new OperationCanceledIssue())).toBeUndefined()
    })

    it('should swallow a canceled operation from another package copy, recognized by its code', () => {
      // Given: an issue branded by another copy of the package
      const canceled = Object.assign(
        Object.create({ [Symbol.for('@ts-foundation/core/issue')]: true }),
        { code: IssueCode.OperationCanceled },
      )

      // Then:
      expect(Resolve.canceledOrThrow(canceled)).toBeUndefined()
    })

    it('should rethrow a failure as is', () => {
      // Given:
      const failure = new NotFoundFailure()

      // Then:
      expect(() => Resolve.canceledOrThrow(failure)).toThrow(failure)
    })

    it('should throw a native error as a FailureInstance', () => {
      expect(() => Resolve.canceledOrThrow(new Error(message))).toThrow(FailureInstance)
    })

  })

})
