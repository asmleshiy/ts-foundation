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
  HttpStatus,
  IssueCode,
  NotFoundFailure,
  OperationCanceledIssue,
  OperationThrottledIssue,
  UpstreamFailure,
  UpstreamTimeoutFailure,
  UpstreamUnavailableFailure,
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

  describe('fromError', () => {

    describe('when the error has a response', () => {

      it.each([
        [408, UpstreamTimeoutFailure, HttpStatus.GatewayTimeout],
        [504, UpstreamTimeoutFailure, HttpStatus.GatewayTimeout],
        [429, UpstreamUnavailableFailure, HttpStatus.ServiceUnavailable],
        [503, UpstreamUnavailableFailure, HttpStatus.ServiceUnavailable],
      ])('should map %d to %o, answering %d', (status, Class, http_status) => {
        // Given:
        const error = clientError(status, data)

        // When:
        const sut = Http.fromError(error)

        // Then:
        expect(sut).toBeInstanceOf(Class)
        expect(sut).toMatchObject({
          args: {
            data,
            message: error.message,
            status,
          },
          http_status,
        })
        expect(sut.cause).toBe(error)
      })

      it.each([400, 401, 403, 404, 409, 418, 500, 502])('should map %d to UpstreamFailure, answering 502', status => {
        // Given:
        const error = clientError(status, data)

        // When:
        const sut = Http.fromError(error)

        // Then: the upstream's status stays in args, never the caller's answer
        expect(sut).toBeInstanceOf(UpstreamFailure)
        expect(sut).toMatchObject({
          args: { status },
          code: IssueCode.Upstream,
          http_status: HttpStatus.BadGateway,
        })
      })

      it('should NOT map a 504 or a 503 to the other\'s class', () => {
        expect(Http.fromError(clientError(504, data))).not.toBeInstanceOf(UpstreamUnavailableFailure)
        expect(Http.fromError(clientError(503, data))).not.toBeInstanceOf(UpstreamTimeoutFailure)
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
        expect(sut).toMatchObject({ code: IssueCode.Connection, args: { message: 'connect ECONNREFUSED' } })
        expect(sut.cause).toBe(error)
      })

      it.each([null, 'boom', { response: null }, { response: { status: '404' } }])('should map %j to ConnectionFailure', value => {
        expect(Http.fromError(value)).toBeInstanceOf(ConnectionFailure)
      })

    })

    describe('when the response data is not an object', () => {

      it('should keep it as args.data', () => {
        expect(Http.fromError(clientError(404, '<html>Not Found</html>'))).toMatchObject({
          args: { data: '<html>Not Found</html>' },
        })
      })

      it.each([null, undefined])('should leave data out of args for %s data', nil => {
        expect(Http.fromError(clientError(404, nil))).not.toHaveProperty('args.data')
      })

    })

    describe('when given an issue', () => {

      it.each([
        ['a failure', () => new NotFoundFailure()],
        ['a cancel', () => new OperationCanceledIssue()],
        ['a reject', () => new OperationThrottledIssue()],
      ])('should return %s untouched', (_, issueOf) => {
        // Given:
        const issue = issueOf()

        // Then:
        expect(Http.fromError(issue)).toBe(issue)
      })

      it('should return a cancel from another package copy untouched, recognized by its brand', () => {
        // Given: an issue branded by another copy of the package
        const cancel = Object.assign(
          Object.create({ [Symbol.for('@ts-foundation/core/issue')]: true }),
          { code: IssueCode.OperationCanceled },
        )

        // Then:
        expect(Http.fromError(cancel)).toBe(cancel)
      })

    })

  })

  describe('throwFailure', () => {

    it('should throw the converted failure', () => {
      expect(() => Http.throwFailure(clientError(404, data))).toThrow(UpstreamFailure)
    })

    it('should throw a cancel as it is', () => {
      // Given:
      const cancel = new OperationCanceledIssue()

      // Then:
      expect(() => Http.throwFailure(cancel)).toThrow(cancel)
    })

  })

  describe('issueOf', () => {

    describe('when the error has a response', () => {

      it('should return the failure of its status', () => {
        // When:
        const sut = Http.issueOf(clientError(503, data))

        // Then:
        expect(sut).toBeInstanceOf(UpstreamUnavailableFailure)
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
