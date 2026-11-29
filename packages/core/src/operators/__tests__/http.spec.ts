import { faker } from '@faker-js/faker'
import {
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'

import { Http } from '..'
import {
  ConnectionFailure,
  Http400BadRequestFailure,
  Http401UnauthorizedFailure,
  Http403ForbiddenFailure,
  Http404NotFoundFailure,
  Http408RequestTimeoutFailure,
  Http409ConflictFailure,
  Http429TooManyRequestsFailure,
  Http500InternalServerErrorFailure,
  Http502BadGatewayFailure,
  Http503ServiceUnavailableFailure,
  Http504GatewayTimeoutFailure,
  HttpFailure,
  IssueCode,
  NilResultFailure,
  NotFoundFailure,
} from '../../exceptions'

const clientError = (status: number, data: unknown): Error => Object.assign(
  new Error(`Request failed with status code ${ status }`),
  { response: { status, data } },
)

describe(Http.name, () => {

  let data: { id: number }

  beforeEach(() => {
    data = { id: faker.number.int() }
  })

  describe('isSuccess', () => {

    it.each([200, 201, 204, 299])('should treat %d as success', status => {
      expect(Http.isSuccess({ status, data })).toBe(true)
    })

    it.each([199, 300, 404, 500])('should NOT treat %d as success', status => {
      expect(Http.isSuccess({ status, data })).toBe(false)
    })

  })

  describe('responseData', () => {

    it('should return the response data', () => {
      expect(Http.responseData({ status: 200, data })).toBe(data)
    })

  })

  describe('responseDataOrThrowNilResult', () => {

    it('should return the response data', () => {
      expect(Http.responseDataOrThrowNilResult({ status: 200, data })).toBe(data)
    })

    it.each([null, undefined])('should throw NilResultFailure for %s data', nil => {
      expect(() => Http.responseDataOrThrowNilResult({ status: 200, data: nil })).toThrow(NilResultFailure)
    })

  })

  describe('fromError', () => {

    describe('when the status has its own class', () => {

      it.each([
        [400, Http400BadRequestFailure],
        [401, Http401UnauthorizedFailure],
        [403, Http403ForbiddenFailure],
        [404, Http404NotFoundFailure],
        [408, Http408RequestTimeoutFailure],
        [409, Http409ConflictFailure],
        [429, Http429TooManyRequestsFailure],
        [500, Http500InternalServerErrorFailure],
        [502, Http502BadGatewayFailure],
        [503, Http503ServiceUnavailableFailure],
        [504, Http504GatewayTimeoutFailure],
      ])('should map %d to %o with the response data as args and the error as cause', (status, Class) => {
        // Given:
        const error = clientError(status, data)

        // When:
        const sut = Http.fromError(error)

        // Then:
        expect(sut).toBeInstanceOf(Class)
        expect(sut).toMatchObject({ http_status: status, args: data })
        expect(sut.cause).toBe(error)
      })

    })

    describe('when the status has no class of its own', () => {

      it('should map it to HttpFailure with that status', () => {
        // Given:
        const error = clientError(418, data)

        // When:
        const sut = Http.fromError(error)

        // Then:
        expect(sut).toBeInstanceOf(HttpFailure)
        expect(sut).toMatchObject({
          code: IssueCode.HttpIssue,
          http_status: 418,
          args: { status: 418, message: error.message },
        })
        expect(sut.cause).toBe(error)
      })

    })

    describe('when the error has no response', () => {

      it('should map it to ConnectionFailure', () => {
        // Given: a request that never got a response
        const error = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' })

        // When:
        const sut = Http.fromError(error)

        // Then:
        expect(sut).toBeInstanceOf(ConnectionFailure)
        expect(sut).toMatchObject({ code: IssueCode.ConnectionIssue, args: { message: 'connect ECONNREFUSED' } })
        expect(sut.cause).toBe(error)
      })

      it.each([null, 'boom', { response: null }, { response: { status: '404' } }])('should map %j to ConnectionFailure', value => {
        expect(Http.fromError(value)).toBeInstanceOf(ConnectionFailure)
      })

    })

    describe('when the response data is not an object', () => {

      it('should wrap it as args.data', () => {
        expect(Http.fromError(clientError(404, '<html>Not Found</html>')).args).toEqual({ data: '<html>Not Found</html>' })
      })

      it.each([null, undefined])('should leave args undefined for %s data', nil => {
        expect(Http.fromError(clientError(404, nil)).args).toBeUndefined()
      })

    })

    describe('when given a failure', () => {

      it('should return it untouched', () => {
        // Given:
        const failure = new NotFoundFailure()

        // Then:
        expect(Http.fromError(failure)).toBe(failure)
      })

    })

  })

  describe('throwFailure', () => {

    it('should throw the converted failure', () => {
      expect(() => Http.throwFailure(clientError(404, data))).toThrow(Http404NotFoundFailure)
    })

  })

  describe('issueOf', () => {

    describe('when the error has a response', () => {

      it('should return the failure of its status', () => {
        // When:
        const sut = Http.issueOf(clientError(503, data))

        // Then:
        expect(sut).toBeInstanceOf(Http503ServiceUnavailableFailure)
      })

    })

    describe('when the error has a request and no response', () => {

      it('should return a ConnectionFailure', () => {
        // Given:
        const error = Object.assign(new Error('connect ECONNREFUSED'), { request: {} })

        // When:
        const sut = Http.issueOf(error)

        // Then:
        expect(sut).toBeInstanceOf(ConnectionFailure)
      })

    })

    describe('when given a failure', () => {

      it('should return it untouched', () => {
        // Given:
        const failure = new NotFoundFailure()

        // Then:
        expect(Http.issueOf(failure)).toBe(failure)
      })

    })

    describe('when the error is not an HTTP client\'s', () => {

      it.each<[string, unknown]>([
        ['a plain error', new Error(faker.lorem.sentence())],
        ['a driver error with a code', Object.assign(new Error(faker.lorem.sentence()), { code: '23505' })],
        ['a response without a numeric status', Object.assign(new Error(), { response: { status: '503' } })],
        ['a null request', Object.assign(new Error(), { request: null })],
        ['a string', faker.lorem.word()],
        ['undefined', undefined],
      ])('should return undefined for %s', (_name, error) => {
        expect(Http.issueOf(error)).toBeUndefined()
      })

    })

  })

})
