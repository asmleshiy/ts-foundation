import { faker } from '@faker-js/faker'
import {
  CommonFailure,
  Failure,
  FailureInstance,
  OperationCanceledIssue,
  Output,
  RejectIssue,
} from '@ts-foundation/core'
import { describe, expect, it } from 'vitest'

const plainFailure = (): Failure => ({
  args: undefined,
  code: faker.string.numeric(),
  http_status: faker.internet.httpStatusCode({ types: ['serverError'] }),
  message: faker.lorem.sentence(),
  method: undefined,
  name: faker.word.noun(),
  sender: undefined,
})

describe(Output.name, () => {

  describe('when built without args', () => {

    it('should hold neither result nor failure', () => {
      // When:
      const sut = new Output()

      // Then:
      expect(sut).toMatchObject({ result: undefined, failure: undefined })
    })

  })

  describe('orThrowFailure', () => {

    it('should return the output when it has no failure', () => {
      // Given: a successful output
      const sut = new Output({ result: faker.string.uuid() })

      // Then: the same output is returned
      expect(Output.orThrowFailure(sut)).toBe(sut)
    })

    it('should rethrow a failure that already is an issue', () => {
      // Given: an output holding an issue instance
      const failure = new CommonFailure()

      // Then: the very same instance is thrown
      expect(() => Output.orThrowFailure(Output.failure(failure))).toThrow(failure)
    })

    it('should wrap a plain failure object into FailureInstance', () => {
      // Given: an output holding a plain failure object
      const failure = plainFailure()

      // When/Then: it is thrown as a FailureInstance carrying the same details
      expect(() => Output.orThrowFailure(Output.failure(failure))).toThrow(expect.objectContaining({
        code: failure.code,
        http_status: failure.http_status,
        message: failure.message,
        name: FailureInstance.name,
      }))
    })

  })

  describe('resultOrThrowFailure', () => {

    it('should return the result when there is no failure', () => {
      // Given: a successful output
      const result = faker.string.uuid()

      // Then: the result is returned
      expect(Output.resultOrThrowFailure(new Output({ result }))).toBe(result)
    })

    it('should throw when there is a failure', () => {
      // Then:
      expect(() => Output.resultOrThrowFailure(Output.failure(new CommonFailure()))).toThrow(CommonFailure)
    })

  })

  describe('fromError', () => {

    it('should return an empty output for a canceled operation', () => {
      // When:
      const sut = Output.fromError(new OperationCanceledIssue())

      // Then:
      expect(sut).toMatchObject({ result: undefined, failure: undefined })
    })

    it('should keep a failure issue as the failure', () => {
      // Given: an error that is already a failure
      const failure = new CommonFailure()

      // Then: it becomes the output failure as-is
      expect(Output.fromError(failure).failure).toBe(failure)
    })

    it('should convert a non-failure issue into FailureInstance', () => {
      // Given: a reject issue, which has no sender/method/args
      const issue = new RejectIssue({ message: faker.lorem.sentence() })

      // When: it is converted
      const { failure } = Output.fromError(issue)

      // Then: its code, message and status are carried over
      expect(failure).toBeInstanceOf(FailureInstance)
      expect(failure).toMatchObject({
        code: issue.code,
        http_status: issue.http_status,
        message: issue.message,
      })
    })

    it('should convert a native error into FailureInstance with its message', () => {
      // Given: a native error
      const error = new Error(faker.lorem.sentence())

      // When: it is converted
      const { failure } = Output.fromError(error)

      // Then: the message survives
      expect(failure).toBeInstanceOf(FailureInstance)
      expect(failure?.message).toBe(error.message)
    })

  })

  describe('fromErrorAsync', () => {

    it('should resolve to the same conversion as fromError', async () => {
      // Given: a native error
      const error = new Error(faker.lorem.sentence())

      // Then:
      await expect(Output.fromErrorAsync(error)).resolves.toEqual(Output.fromError(error))
    })

  })

})
