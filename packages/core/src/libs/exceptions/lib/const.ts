import { Enum, ObjectValues } from '../../types'

export const ISSUE_METADATA = Symbol('issue-metadata' satisfies Lowercase<string>)

export const HTTP_STATUS = Object.freeze({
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
} as const satisfies Enum<number>)
export type HttpStatus = ObjectValues<typeof HTTP_STATUS>

export const ISSUE_SCOPE = Object.freeze({
  Reject: 1,
  Common: 2,
  Http: 3,
  Sdk: 4,
} as const satisfies Enum<number>)
export type IssueScope = ObjectValues<typeof ISSUE_SCOPE>

type IssueReasonCode =
  | `${ IssueScope }.${ number }`
  | `${ IssueScope }.${ number }.${ number }`

export const ISSUE_CODE = Object.freeze({
  // Reject
  RejectIssue: `${ ISSUE_SCOPE.Reject }.0`,
  OperationFailed: `${ ISSUE_SCOPE.Reject }.1`,
  OperationCanceled: `${ ISSUE_SCOPE.Reject }.2`,
  OperationAborted: `${ ISSUE_SCOPE.Reject }.3`,
  OperationThrottled: `${ ISSUE_SCOPE.Reject }.4`,
  // Common
  CommonIssue: `${ ISSUE_SCOPE.Common }.0`,
  Invalid: `${ ISSUE_SCOPE.Common }.1`,
  NilResult: `${ ISSUE_SCOPE.Common }.2`,
  ConditionIssue: `${ ISSUE_SCOPE.Common }.3`,
  NotFound: `${ ISSUE_SCOPE.Common }.4`,
  Exists: `${ ISSUE_SCOPE.Common }.5`,
  Empty: `${ ISSUE_SCOPE.Common }.6`,
  EmptyString: `${ ISSUE_SCOPE.Common }.6.1`,
  EmptyArray: `${ ISSUE_SCOPE.Common }.6.2`,
  EmptyObject: `${ ISSUE_SCOPE.Common }.6.3`,
  // Http
  HttpIssue: `${ ISSUE_SCOPE.Http }.0`,
  // Http:400
  Http400BadRequest: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.BadRequest }`,
  Http400ValidationIssue: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.BadRequest }.1`,
  // Http:401
  Http401Unauthorized: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }`,
  Http401ApiKeyIssue: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.1`,
  Http401OAuthIssue: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.2`,
  Http401BearerIssue: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.3`,
  Http401BasicIssue: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.4`,
  Http401TokenIssue: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.5`,
  Http401InvalidCredentials: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.6`,
  Http401Exists: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.7`,
  Http401NotExists: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.8`,
  Http401Blocked: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.9`,
  Http401Authenticated: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.10`,
  Http401SessionIssue: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Unauthorized }.11`,
  // Http:403
  Http403Forbidden: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Forbidden }`,
  Http403AccessIssue: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Forbidden }.1`,
  Http403PermissionIssue: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.Forbidden }.2`,
  // Http:404
  Http404NotFound: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.NotFound }`,
  // Http:408
  Http408RequestTimeout: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.RequestTimeout }`,
  // Http:500
  Http500InternalServerError: `${ ISSUE_SCOPE.Http }.${ HTTP_STATUS.InternalServerError }`,
  // Sdk
  SdkIssue: `${ ISSUE_SCOPE.Sdk }.0`,
  ConnectionIssue: `${ ISSUE_SCOPE.Sdk }.1`,
  DatabaseIssue: `${ ISSUE_SCOPE.Sdk }.2`,
  DatabaseSchemaIssue: `${ ISSUE_SCOPE.Sdk }.2.1`,
  DatabaseIndexIssue: `${ ISSUE_SCOPE.Sdk }.2.2`,
  DatabaseUniqueIssue: `${ ISSUE_SCOPE.Sdk }.2.3`,
  DatabaseQueryIssue: `${ ISSUE_SCOPE.Sdk }.2.4`,
  DatabaseTransactionIssue: `${ ISSUE_SCOPE.Sdk }.2.5`,
} as const satisfies Enum<IssueReasonCode>)
export type IssueCode = ObjectValues<typeof ISSUE_CODE>
export const typeofIssueCode = (key: string): key is IssueCode => Object.values(ISSUE_CODE).includes(key as any)
