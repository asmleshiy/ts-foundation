import { Enum, ObjectValues } from '../../types'

export const ISSUE_METADATA: unique symbol = Symbol('issue-metadata' satisfies Lowercase<string>)

export const HTTP_STATUS = {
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

Object.freeze(HTTP_STATUS satisfies Enum<number>)

export type HttpStatus = ObjectValues<typeof HTTP_STATUS>

export const ISSUE_SCOPE = {
  Reject: 1,
  Common: 2,
  Http: 3,
  Sdk: 4,
} as const

Object.freeze(ISSUE_SCOPE satisfies Enum<number>)

export type IssueScope = ObjectValues<typeof ISSUE_SCOPE>

type IssueReasonCode =
  | `${ IssueScope }.${ number }`
  | `${ IssueScope }.${ number }.${ number }`

export const ISSUE_CODE = {
  // Reject
  RejectIssue: '1.0',
  OperationFailed: '1.1',
  OperationCanceled: '1.2',
  OperationAborted: '1.3',
  OperationThrottled: '1.4',
  // Common
  CommonIssue: '2.0',
  Invalid: '2.1',
  NilResult: '2.2',
  ConditionIssue: '2.3',
  NotFound: '2.4',
  Exists: '2.5',
  Empty: '2.6',
  EmptyString: '2.6.1',
  EmptyArray: '2.6.2',
  EmptyObject: '2.6.3',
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
  // Http:500
  Http500InternalServerError: '3.500',
  // Sdk
  SdkIssue: '4.0',
  ConnectionIssue: '4.1',
  DatabaseIssue: '4.2',
  DatabaseSchemaIssue: '4.2.1',
  DatabaseIndexIssue: '4.2.2',
  DatabaseUniqueIssue: '4.2.3',
  DatabaseQueryIssue: '4.2.4',
  DatabaseTransactionIssue: '4.2.5',
} as const

Object.freeze(ISSUE_CODE satisfies Enum<IssueReasonCode>)

export type IssueCode = ObjectValues<typeof ISSUE_CODE>
export const typeofIssueCode = (key: string): key is IssueCode => Object.values(ISSUE_CODE).includes(key as any)
