import { Enum, ObjectValues } from '../../types'

/**
 * @description Symbol of the metadata bag every issue carries: a `Record<string, unknown>` that is never
 * serialized.
 *
 * @example
 *
 * ```ts
 * import { ISSUE_METADATA, NotFoundFailure } from '@ts-foundation/core'
 *
 * const failure = new NotFoundFailure()
 *
 * failure[ISSUE_METADATA].retries = 3
 *
 * ```
 */
export const ISSUE_METADATA: unique symbol = Symbol('issue-metadata')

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
  Sdk: 4,
} as const

Object.freeze(IssueScope satisfies Enum<number>)

export type IssueScope = ObjectValues<typeof IssueScope>

type LibraryIssueCode =
  | `${ IssueScope }.${ number }`
  | `${ IssueScope }.${ number }.${ number }`

/**
 * @description The library's issue codes, `scope.code[.sub]`; an HTTP code carries its status
 * (`Http401SessionIssue` → `'3.401.11'`). The key is the default message of the matching issue class.
 *
 * @example
 *
 * ```ts
 * import { IssueCode } from '@ts-foundation/core'
 *
 * IssueCode.NotFound // '2.4'
 *
 * const code: IssueCode = '3.404'
 *
 * ```
 */
export const IssueCode = {
  // Reject
  RejectIssue: '1.0',
  OperationFailed: '1.1',
  OperationCanceled: '1.2',
  OperationAborted: '1.3',
  OperationThrottled: '1.4',
  OperationTimedOut: '1.5',
  // Common
  CommonIssue: '2.0',
  Invalid: '2.1',
  Validation: '2.1.1',
  NilResult: '2.2',
  ConditionIssue: '2.3',
  NotFound: '2.4',
  Exists: '2.5',
  Empty: '2.6',
  EmptyString: '2.6.1',
  EmptyArray: '2.6.2',
  EmptyObject: '2.6.3',
  RuntimeIssue: '2.7',
  TypeIssue: '2.7.1',
  // Http
  HttpIssue: '3.0',
  // Http:400
  Http400BadRequest: '3.400',
  Http400ValidationIssue: '3.400.1',
  // Http:401
  Http401Unauthorized: '3.401',
  Http401ApiKeyIssue: '3.401.1',
  Http401OAuthIssue: '3.401.2',
  Http401BearerIssue: '3.401.3',
  Http401BasicIssue: '3.401.4',
  Http401TokenIssue: '3.401.5',
  Http401InvalidCredentials: '3.401.6',
  Http401Exists: '3.401.7',
  Http401NotExists: '3.401.8',
  Http401Blocked: '3.401.9',
  Http401Authenticated: '3.401.10',
  Http401SessionIssue: '3.401.11',
  // Http:403
  Http403Forbidden: '3.403',
  Http403AccessIssue: '3.403.1',
  Http403PermissionIssue: '3.403.2',
  // Http:404
  Http404NotFound: '3.404',
  // Http:408
  Http408RequestTimeout: '3.408',
  // Http:409
  Http409Conflict: '3.409',
  // Http:429
  Http429TooManyRequests: '3.429',
  // Http:500
  Http500InternalServerError: '3.500',
  // Http:502
  Http502BadGateway: '3.502',
  // Http:503
  Http503ServiceUnavailable: '3.503',
  // Http:504
  Http504GatewayTimeout: '3.504',
  // Sdk
  SdkIssue: '4.0',
  ConnectionIssue: '4.1',
  DatabaseIssue: '4.2',
  DatabaseSchemaIssue: '4.2.1',
  DatabaseIndexIssue: '4.2.2',
  DatabaseUniqueIssue: '4.2.3',
  DatabaseQueryIssue: '4.2.4',
  DatabaseTransactionIssue: '4.2.5',
  StoreIssue: '4.3',
} as const

Object.freeze(IssueCode satisfies Enum<LibraryIssueCode>)

export type IssueCode = ObjectValues<typeof IssueCode>
