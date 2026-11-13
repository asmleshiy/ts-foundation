import { faker } from '@faker-js/faker'
import {
  CommonFailure,
  OperationCanceledIssue,
  RejectIssue,
  Resolve,
} from '@ts-foundation/core'
import { describe, expect, it } from 'vitest'

describe(Resolve.name, () => {

  describe('fromError', () => {

    it('should return an issue instance untouched', () => {
      // Given:
      const issue = new RejectIssue()

      // Then:
      expect(Resolve.fromError(issue)).toBe(issue)
    })

    it('should wrap a native error into RejectIssue keeping its message', () => {
      // Given:
      const error = new Error(faker.lorem.sentence())

      // When:
      const result = Resolve.fromError(error)

      // Then:
      expect(result).toBeInstanceOf(RejectIssue)
      expect(result.message).toBe(error.message)
    })

  })

  describe('canceledOrThrowError', () => {

    it('should swallow a canceled operation', () => {
      expect(Resolve.canceledOrThrowError(new OperationCanceledIssue())).toBeUndefined()
    })

    it('should throw any other error as RejectIssue', () => {
      expect(() => Resolve.canceledOrThrowError(new Error(faker.lorem.sentence()))).toThrow(RejectIssue)
    })

    it('should wrap a failure into RejectIssue, since failures are not issue instances', () => {
      expect(() => Resolve.canceledOrThrowError(new CommonFailure())).toThrow(RejectIssue)
    })

  })

})
