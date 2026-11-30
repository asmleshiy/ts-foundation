import {
  ConnectionFailure,
  Failure,
  FailureInstanceConstructorArgs,
  HttpStatus,
  isFailure,
  NilResultFailure,
  UpstreamFailure,
  UpstreamTimeoutFailure,
  UpstreamUnavailableFailure,
} from '../../exceptions'
import { Checkbox } from '../../types'
import { inRange, isNil } from '../../utils'

import { messageOf } from './caught'
import { SimpleResponse } from './http.types'

type FailureClass = new (args?: Checkbox<FailureInstanceConstructorArgs>) => Failure

/**
 * @description The upstream statuses with a failure of their own; any other gives `UpstreamFailure`.
 */
const UPSTREAM_BY_STATUS: ReadonlyMap<number, FailureClass> = new Map<number, FailureClass>([
  [HttpStatus.RequestTimeout, UpstreamTimeoutFailure],
  [HttpStatus.GatewayTimeout, UpstreamTimeoutFailure],
  [HttpStatus.TooManyRequests, UpstreamUnavailableFailure],
  [HttpStatus.ServiceUnavailable, UpstreamUnavailableFailure],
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
 *   .catch(Http.throwFailure) // an Upstream*Failure, or ConnectionFailure without a response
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
   * @description The failure for an HTTP client error, keeping the error as `cause`. The upstream's status is the
   * upstream's fault, never the caller's: it goes in `args` (`status`, `message`, `data` when the response has
   * any), and the failure answers with its own status.
   *
   * - a failure is returned as is;
   * - 408 and 504 give `UpstreamTimeoutFailure` (504), 429 and 503 `UpstreamUnavailableFailure` (503), any other
   *   status `UpstreamFailure` (502);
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
    const Upstream = UPSTREAM_BY_STATUS.get(status) ?? UpstreamFailure

    return new Upstream({
      args: {
        message: messageOf(e),
        status,
        ...isNil(data) ? {} : { data },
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
