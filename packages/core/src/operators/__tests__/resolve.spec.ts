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

  describe('asVoid and asUndefined', () => {

    it('should drop the result', () => {
      expect(Resolve.asVoid()).toBeUndefined()
      expect(Resolve.asUndefined()).toBeUndefined()
    })

  })

  describe('fromError', () => {

    describe('when given an issue', () => {

      it.each([
        new OperationAbortedIssue(),
        new NotFoundFailure(),
      ])('should return %o as is', issue => {
        expect(Resolve.fromError(issue)).toBe(issue)
      })

    })

    describe('when given a native error', () => {

      it('should wrap it into a FailureInstance that keeps it as cause', () => {
        // Given:
        const error = new Error(message)

        // When:
        const sut = Resolve.fromError(error)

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
        const sut = Resolve.fromError(value)

        // Then:
        expect(sut).toBeInstanceOf(FailureInstance)
        expect(sut.message).toBe(expected)
        expect(sut.cause).toBe(value)
      })

    })

  })

  describe('throwError', () => {

    it('should throw the converted issue', () => {
      expect(() => Resolve.throwError(new Error(message))).toThrow(FailureInstance)
    })

  })

  describe('canceledOrThrowError', () => {

    it('should swallow a canceled operation', () => {
      expect(Resolve.canceledOrThrowError(new OperationCanceledIssue())).toBeUndefined()
    })

    it('should swallow a canceled operation from another package copy, recognized by its code', () => {
      // Given: an issue branded by another copy of the package
      const canceled = Object.assign(
        Object.create({ [Symbol.for('@ts-foundation/core/issue')]: true }),
        { code: IssueCode.OperationCanceled },
      )

      // Then:
      expect(Resolve.canceledOrThrowError(canceled)).toBeUndefined()
    })

    it('should rethrow a failure as is', () => {
      // Given:
      const failure = new NotFoundFailure()

      // Then:
      expect(() => Resolve.canceledOrThrowError(failure)).toThrow(failure)
    })

    it('should throw a native error as a FailureInstance', () => {
      expect(() => Resolve.canceledOrThrowError(new Error(message))).toThrow(FailureInstance)
    })

  })

})
