import {
  ConnectionFailure,
  Failure,
  FailureInstanceConstructorArgs,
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
  HttpStatus,
  isFailure,
  NilResultFailure,
} from '../../exceptions'
import { Checkbox } from '../../types'
import { inRange, isNil } from '../../utils'

import { messageOf } from './caught'
import { SimpleResponse } from './http.types'

type FailureClass = new (args?: Checkbox<FailureInstanceConstructorArgs>) => Failure

const FAILURE_BY_STATUS: ReadonlyMap<number, FailureClass> = new Map<number, FailureClass>([
  [HttpStatus.BadRequest, Http400BadRequestFailure],
  [HttpStatus.Unauthorized, Http401UnauthorizedFailure],
  [HttpStatus.Forbidden, Http403ForbiddenFailure],
  [HttpStatus.NotFound, Http404NotFoundFailure],
  [HttpStatus.RequestTimeout, Http408RequestTimeoutFailure],
  [HttpStatus.Conflict, Http409ConflictFailure],
  [HttpStatus.TooManyRequests, Http429TooManyRequestsFailure],
  [HttpStatus.InternalServerError, Http500InternalServerErrorFailure],
  [HttpStatus.BadGateway, Http502BadGatewayFailure],
  [HttpStatus.ServiceUnavailable, Http503ServiceUnavailableFailure],
  [HttpStatus.GatewayTimeout, Http504GatewayTimeoutFailure],
])

const responseOf = (e: unknown): SimpleResponse | undefined => {
  if (typeof e !== 'object' || e === null || !('response' in e)) return undefined

  const { response } = e

  if (typeof response !== 'object' || response === null) return undefined
  if (!('status' in response) || typeof response.status !== 'number') return undefined

  return {
    status: response.status,
    data: 'data' in response ? response.data : undefined,
  }
}

const isRequestError = (e: unknown): boolean => {
  if (responseOf(e)) return true
  if (typeof e !== 'object' || e === null || !('request' in e)) return false

  return typeof e.request === 'object' && e.request !== null
}

const argsOf = (data: unknown): object | undefined => {
  if (isNil(data)) return undefined

  return typeof data === 'object' ? data : { data }
}

/**
 * @description Helpers for HTTP responses and HTTP client errors.
 *
 * @example
 *
 * ```ts
 * import { Http } from '@ts-foundation/core'
 *
 * const user = await client
 *   .get<User>(`/users/${ id }`)
 *   .then(Http.responseDataOrThrowNilResult)
 *   .catch(Http.throwFailure) // 404 → Http404NotFoundFailure, no response → ConnectionFailure
 *
 * ```
 */
export abstract class Http {

  /**
   * @description `200 <= status < 300`.
   */
  static isSuccess = <T>({ status }: SimpleResponse<T>): boolean => inRange(status, 200, 300)

  /**
   * @description The response data.
   */
  static responseData = <T>({ data }: SimpleResponse<T>): T => data

  /**
   * @description The response data, or `NilResultFailure` when it is `null` or `undefined`.
   */
  static responseDataOrThrowNilResult = <T>({ data }: SimpleResponse<T>): NonNullable<T> | never => {
    if (isNil(data)) {
      throw new NilResultFailure()
    }

    return data as NonNullable<T>
  }

  /**
   * @description The failure for an HTTP client error, keeping the error as `cause`:
   *
   * - a failure is returned as is;
   * - a status with its own class (400, 401, 403, 404, 408, 409, 429, 500, 502, 503, 504) gives that class,
   *   with the response data as `args`;
   * - any other status gives an `HttpFailure` with that status;
   * - an error without a response (the request never got one) gives a `ConnectionFailure`.
   */
  static fromError = (e: unknown): Failure => {
    if (isFailure(e)) return e

    const response = responseOf(e)

    if (!response) {
      return new ConnectionFailure({
        args: { message: messageOf(e) },
        cause: e,
      })
    }

    const { data, status } = response
    const MappedFailure = FAILURE_BY_STATUS.get(status)

    if (MappedFailure) {
      return new MappedFailure({
        args: argsOf(data),
        cause: e,
      })
    }

    return new HttpFailure({
      http_status: status,
      args: {
        status,
        message: messageOf(e),
      },
      cause: e,
    })
  }

  /**
   * @description `Http.fromError(e)` for an HTTP client's error, one carrying a `response` with a numeric `status` or a
   * `request` that got none, and for a failure; `undefined` for anything else. An `IssueTransformer`, so a database
   * error that reaches it is left to the next transformer instead of becoming a `ConnectionFailure`.
   *
   * @example
   *
   * ```ts
   * TsFoundation.setTransformers({ transformers: [Http.issueOf] })
   * ```
   */
  static issueOf = (e: unknown): Failure | undefined => {
    if (!isFailure(e) && !isRequestError(e)) return undefined

    return Http.fromError(e)
  }

  /**
   * @description Throws `Http.fromError(e)`.
   */
  static throwFailure = (e: unknown): never => {
    throw Http.fromError(e)
  }

}
