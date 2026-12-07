import {
  ConnectionFailure,
  Failure,
  FailureInstanceConstructorArgs,
  HttpStatus,
  isFailure,
  isIssue,
  Issue,
  UpstreamFailure,
  UpstreamTimeoutFailure,
  UpstreamUnavailableFailure,
} from '../../exceptions'
import { Checkbox } from '../../types'
import { isNil } from '../../utils'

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
 * @description The failure of an HTTP client error: the `Upstream…Failure` of its response's status, or
 * `ConnectionFailure` without a response, keeping the error as `cause`.
 */
const failureOf = (e: unknown): Failure => {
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
 * @description Helpers for HTTP responses and HTTP client errors.
 *
 * @example
 *
 * ```ts
 * import { Http, Value } from '@ts-foundation/core'
 *
 * const user = await client
 *   .get<User | null>(`/users/${ id }`)
 *   .then(Http.responseData)
 *   .then(Value.present)
 *   .catch(Http.throwFailure) // an Upstream*Failure, ConnectionFailure without a response, an issue as is
 *
 * ```
 */
export abstract class Http {

  /**
   * @description `200 <= status < 300`.
   */
  static isSuccess = <T>({ status }: SimpleResponse<T>): boolean => status >= 200 && status < 300

  /**
   * @description The response data.
   */
  static responseData = <T>({ data }: SimpleResponse<T>): T => data

  /**
   * @description The issue for anything caught: an issue of the library as is, a failure, a cancel or a reject alike;
   * else the failure for an HTTP client error, keeping the error as `cause`. The upstream's status is the upstream's
   * fault, never the caller's: it goes in `args` (`status`, `message`, `data` when the response has any), and the
   * failure answers with its own status.
   *
   * - 408 and 504 give `UpstreamTimeoutFailure` (504), 429 and 503 `UpstreamUnavailableFailure` (503), any other
   *   status `UpstreamFailure` (502);
   * - an error without a response (the request never got one) gives a `ConnectionFailure`.
   */
  static fromError = (e: unknown): Issue => isIssue(e) ? e : failureOf(e)

  /**
   * @description The failure `Http.fromError` gives for an HTTP client's error, one carrying a `response` with a
   * numeric `status` or a `request` that got none; a failure as is; `undefined` for anything else. An
   * `IssueTransformer`, so a database error that reaches it is left to the next transformer instead of becoming a
   * `ConnectionFailure`.
   *
   * @example
   *
   * ```ts
   * TsFoundation.setTransformers({ transformers: [Http.issueOf] })
   * ```
   */
  static issueOf = (e: unknown): Failure | undefined => {
    if (isFailure(e)) return e

    return isRequestError(e) ? failureOf(e) : undefined
  }

  /**
   * @description Throws `Http.fromError(e)`: an issue of the library as is, an HTTP client error as its failure.
   */
  static throwFailure = (e: unknown): never => {
    throw Http.fromError(e)
  }

}
