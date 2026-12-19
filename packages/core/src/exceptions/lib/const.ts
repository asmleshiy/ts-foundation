import { Enum, ObjectValues } from '../../types'

/**
 * @description HTTP status codes by name.
 *
 * @example
 *
 * ```ts
 * import { HttpStatus } from '@ts-foundation/core'
 *
 * HttpStatus.NotFound // 404
 *
 * const status: HttpStatus = 404
 *
 * ```
 */
export const HttpStatus = {
  Continue: 100,
  SwitchingProtocols: 101,
  Processing: 102,
  Success: 200,
  Created: 201,
  Accepted: 202,
  NoContent: 204,
  ResetContent: 205,
  PartialContent: 206,
  MultiStatus: 207,
  AlreadyReported: 208,
  IMUsed: 226,
  Ambiguous: 300,
  MovedPermanently: 301,
  Found: 302,
  SeeOther: 303,
  NotModified: 304,
  UseProxy: 305,
  TemporaryRedirect: 307,
  PermanentRedirect: 308,
  BadRequest: 400,
  Unauthorized: 401,
  PaymentRequired: 402,
  Forbidden: 403,
  NotFound: 404,
  MethodNotAllowed: 405,
  NotAcceptable: 406,
  ProxyAuthenticationRequired: 407,
  RequestTimeout: 408,
  Conflict: 409,
  Gone: 410,
  LengthRequired: 411,
  PreconditionFailed: 412,
  PayloadTooLarge: 413,
  URITooLong: 414,
  UnsupportedMediaType: 415,
  RequestedRangeNotSatisfiable: 416,
  ExpectationFailed: 417,
  IAmATeapot: 418,
  MisdirectedRequest: 421,
  UnprocessableEntity: 422,
  FailedDependency: 424,
  PreconditionRequired: 428,
  TooManyRequests: 429,
  InternalServerError: 500,
  NotImplemented: 501,
  BadGateway: 502,
  ServiceUnavailable: 503,
  GatewayTimeout: 504,
  HTTPVersionNotSupported: 505,
} as const

Object.freeze(HttpStatus satisfies Enum<number>)

export type HttpStatus = ObjectValues<typeof HttpStatus>

/**
 * @description The scopes of the library's issue codes: the first part of every `IssueCode`. Scopes 0–9 are
 * reserved for the library; custom codes start at scope 10 (see `defineIssueCodes`).
 *
 * @example
 *
 * ```ts
 * import { IssueScope } from '@ts-foundation/core'
 *
 * IssueScope.Http // 3
 *
 * ```
 */
export const IssueScope = {
  Reject: 1,
  Common: 2,
  Http: 3,
  Infrastructure: 4,
} as const

Object.freeze(IssueScope satisfies Enum<number>)

export type IssueScope = ObjectValues<typeof IssueScope>

type LibraryIssueCode =
  | `${ IssueScope }.${ number }`
  | `${ IssueScope }.${ number }.${ number }`

/**
 * @description The library's issue codes, `scope.code[.sub]`, the stable identifier a client switches on: `code` counts
 * within the scope and `sub` names a subclass, so a prefix matches a family (`'3.3'` and `'3.3.1'`, any upstream
 * failure). A code says what went wrong, `http_status` how to answer. A code the library stops using is retired,
 * never given to another meaning.
 *
 * @example
 *
 * ```ts
 * import { IssueCode } from '@ts-foundation/core'
 *
 * IssueCode.NotFound // '2.4'
 *
 * const code: IssueCode = '3.1'
 *
 * ```
 */
export const IssueCode = {
  // Reject
  Reject: '1.0',
  OperationCanceled: '1.2',
  OperationAborted: '1.3',
  OperationThrottled: '1.4',
  OperationTimedOut: '1.5',
  // Common
  Validation: '2.1',
  NilResult: '2.2',
  Condition: '2.3',
  NotFound: '2.4',
  Conflict: '2.5',
  Empty: '2.6',
  Runtime: '2.7',
  Type: '2.7.1',
  Bulk: '2.8',
  // Http
  Unauthorized: '3.1',
  Forbidden: '3.2',
  Upstream: '3.3',
  UpstreamUnavailable: '3.3.1',
  UpstreamTimeout: '3.3.2',
  // Infrastructure
  Connection: '4.1',
  Database: '4.2',
  Store: '4.3',
} as const

Object.freeze(IssueCode satisfies Enum<LibraryIssueCode>)

export type IssueCode = ObjectValues<typeof IssueCode>
