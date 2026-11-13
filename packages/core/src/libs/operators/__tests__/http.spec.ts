import { faker } from '@faker-js/faker'
import {
  CommonFailure,
  Http,
  Http400BadRequestFailure,
  Http401UnauthorizedFailure,
  Http403ForbiddenFailure,
  Http404NotFoundFailure,
  Http408RequestTimeoutFailure,
  Http500InternalServerErrorFailure,
  HTTP_STATUS,
  HttpError,
  HttpFailure,
  NilResultFailure,
} from '@ts-foundation/core'
import { describe, expect, it } from 'vitest'

const httpError = (status: number, data: unknown = undefined): HttpError => ({
  message: faker.lorem.sentence(),
  name: faker.word.noun(),
  response: { data, status },
})

describe(Http.name, () => {

  describe(Http.isSuccess.name, () => {

    it.each([200, 201, 204, 299])('should treat %d as success', status => {
      expect(Http.isSuccess({ data: undefined, status })).toBe(true)
    })

    it.each([199, 300, 404, 500])('should NOT treat %d as success', status => {
      expect(Http.isSuccess({ data: undefined, status })).toBe(false)
    })

  })

  describe(Http.responseDataOrThrowNilResult.name, () => {

    it('should return the response data', () => {
      // Given: a response with data
      const data = { id: faker.string.uuid() }

      // Then: the data is returned as-is
      expect(Http.responseDataOrThrowNilResult({ data, status: 200 })).toBe(data)
    })

    it.each([null, undefined])('should throw NilResultFailure for %s data', data => {
      expect(() => Http.responseDataOrThrowNilResult({ data, status: 200 })).toThrow(NilResultFailure)
    })

  })

  describe('fromError', () => {

    it.each([
      { status: HTTP_STATUS.BadRequest, Failure: Http400BadRequestFailure },
      { status: HTTP_STATUS.Unauthorized, Failure: Http401UnauthorizedFailure },
      { status: HTTP_STATUS.Forbidden, Failure: Http403ForbiddenFailure },
      { status: HTTP_STATUS.NotFound, Failure: Http404NotFoundFailure },
      { status: HTTP_STATUS.RequestTimeout, Failure: Http408RequestTimeoutFailure },
      { status: HTTP_STATUS.InternalServerError, Failure: Http500InternalServerErrorFailure },
    ])('should map status $status to $Failure.name carrying the response data', ({ status, Failure }) => {
      const data = { reason: faker.lorem.word() }

      const result = Http.fromError(httpError(status, data))

      expect(result).toBeInstanceOf(Failure)
      expect(result.args).toBe(data)
    })

    it('should map an unknown status to HttpFailure with that status', () => {
      // Given: an error with an unmapped status
      const error = httpError(HTTP_STATUS.BadGateway)

      // When: it is converted
      const result = Http.fromError(error)

      // Then: a generic HttpFailure keeps the status and message
      expect(result).toBeInstanceOf(HttpFailure)
      expect(result).toMatchObject({
        http_status: HTTP_STATUS.BadGateway,
        args: {
          status: HTTP_STATUS.BadGateway,
          message: error.message,
        },
      })
    })

    it('should return an existing failure untouched', () => {
      // Given: an error that already is a failure
      const failure = new CommonFailure()

      // Then: the same instance comes back
      expect(Http.fromError(failure)).toBe(failure)
    })

  })

  describe('throwFailure', () => {

    it('should throw the converted failure', () => {
      // Then:
      expect(() => Http.throwFailure(httpError(HTTP_STATUS.NotFound))).toThrow(Http404NotFoundFailure)
    })

  })

})
