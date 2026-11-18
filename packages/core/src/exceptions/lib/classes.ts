import { Checkbox } from '../../types'

import { HttpStatus, IssueCode } from './const'
import {
  FailureInstance,
  issueArgs,
  IssueInstance,
} from './issue'
import { FailureInstanceConstructorArgs, IssueInstanceConstructorArgs } from './types'

/**
 * @description An expected outcome rather than an error, such as a canceled or throttled operation.
 */
export class RejectIssue extends IssueInstance {

  readonly name: string = 'RejectIssue'

  constructor (args?: Checkbox<IssueInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'RejectIssue', HttpStatus.InternalServerError, args))
  }

}

export class OperationFailedIssue extends RejectIssue {

  readonly name: string = 'OperationFailedIssue'

  constructor (args?: Checkbox<IssueInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'OperationFailed', HttpStatus.BadRequest, args))
  }

}

export class OperationCanceledIssue extends RejectIssue {

  readonly name: string = 'OperationCanceledIssue'

  constructor (args?: Checkbox<IssueInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'OperationCanceled', HttpStatus.BadRequest, args))
  }

}

export class OperationAbortedIssue extends RejectIssue {

  readonly name: string = 'OperationAbortedIssue'

  constructor (args?: Checkbox<IssueInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'OperationAborted', HttpStatus.BadRequest, args))
  }

}

export class OperationThrottledIssue extends RejectIssue {

  readonly name: string = 'OperationThrottledIssue'

  constructor (args?: Checkbox<IssueInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'OperationThrottled', HttpStatus.TooManyRequests, args))
  }

}

export class OperationTimedOutIssue extends RejectIssue {

  readonly name: string = 'OperationTimedOutIssue'

  constructor (args?: Checkbox<IssueInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'OperationTimedOut', HttpStatus.GatewayTimeout, args))
  }

}

/**
 * @description A failure of a check on a value: invalid, missing, empty, already existing.
 */
export class CommonFailure extends FailureInstance {

  readonly name: string = 'CommonFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'CommonIssue', HttpStatus.InternalServerError, args))
  }

}

export class InvalidFailure extends CommonFailure {

  readonly name: string = 'InvalidFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Invalid', HttpStatus.InternalServerError, args))
  }

}

export class NilResultFailure extends CommonFailure {

  readonly name: string = 'NilResultFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'NilResult', HttpStatus.InternalServerError, args))
  }

}

export class ConditionFailure extends CommonFailure {

  readonly name: string = 'ConditionFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'ConditionIssue', HttpStatus.InternalServerError, args))
  }

}

export class NotFoundFailure extends CommonFailure {

  readonly name: string = 'NotFoundFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'NotFound', HttpStatus.InternalServerError, args))
  }

}

export class ExistsFailure extends CommonFailure {

  readonly name: string = 'ExistsFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Exists', HttpStatus.InternalServerError, args))
  }

}

export class EmptyFailure extends CommonFailure {

  readonly name: string = 'EmptyFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Empty', HttpStatus.InternalServerError, args))
  }

}

export class EmptyStringFailure extends CommonFailure {

  readonly name: string = 'EmptyStringFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'EmptyString', HttpStatus.InternalServerError, args))
  }

}

export class EmptyArrayFailure extends CommonFailure {

  readonly name: string = 'EmptyArrayFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'EmptyArray', HttpStatus.InternalServerError, args))
  }

}

export class EmptyObjectFailure extends CommonFailure {

  readonly name: string = 'EmptyObjectFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'EmptyObject', HttpStatus.InternalServerError, args))
  }

}

export class RuntimeFailure extends CommonFailure {

  readonly name: string = 'RuntimeFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'RuntimeIssue', HttpStatus.InternalServerError, args))
  }

}

export class TypeFailure extends RuntimeFailure {

  readonly name: string = 'TypeFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'TypeIssue', HttpStatus.InternalServerError, args))
  }

}

/**
 * @description A failure of an HTTP request or response; `http_status` is the status to answer with.
 */
export class HttpFailure extends FailureInstance {

  readonly name: string = 'HttpFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'HttpIssue', HttpStatus.InternalServerError, args))
  }

}

export class Http400BadRequestFailure extends HttpFailure {

  readonly name: string = 'Http400BadRequestFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http400BadRequest', HttpStatus.BadRequest, args))
  }

}

export class Http400ValidationFailure extends Http400BadRequestFailure {

  readonly name: string = 'Http400ValidationFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http400ValidationIssue', HttpStatus.BadRequest, args))
  }

}

export class Http401UnauthorizedFailure extends HttpFailure {

  readonly name: string = 'Http401UnauthorizedFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http401Unauthorized', HttpStatus.Unauthorized, args))
  }

}

export class Http401ApiKeyFailure extends Http401UnauthorizedFailure {

  readonly name: string = 'Http401ApiKeyFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http401ApiKeyIssue', HttpStatus.Unauthorized, args))
  }

}

export class Http401OAuthFailure extends Http401UnauthorizedFailure {

  readonly name: string = 'Http401OAuthFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http401OAuthIssue', HttpStatus.Unauthorized, args))
  }

}

export class Http401BearerFailure extends Http401UnauthorizedFailure {

  readonly name: string = 'Http401BearerFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http401BearerIssue', HttpStatus.Unauthorized, args))
  }

}

export class Http401BasicFailure extends Http401UnauthorizedFailure {

  readonly name: string = 'Http401BasicFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http401BasicIssue', HttpStatus.Unauthorized, args))
  }

}

export class Http401TokenFailure extends Http401UnauthorizedFailure {

  readonly name: string = 'Http401TokenFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http401TokenIssue', HttpStatus.Unauthorized, args))
  }

}

export class Http401InvalidCredentialsFailure extends Http401UnauthorizedFailure {

  readonly name: string = 'Http401InvalidCredentialsFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http401InvalidCredentials', HttpStatus.Unauthorized, args))
  }

}

export class Http401ExistsFailure extends Http401UnauthorizedFailure {

  readonly name: string = 'Http401ExistsFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http401Exists', HttpStatus.Unauthorized, args))
  }

}

export class Http401NotExistsFailure extends Http401UnauthorizedFailure {

  readonly name: string = 'Http401NotExistsFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http401NotExists', HttpStatus.Unauthorized, args))
  }

}

export class Http401BlockedFailure extends Http401UnauthorizedFailure {

  readonly name: string = 'Http401BlockedFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http401Blocked', HttpStatus.Unauthorized, args))
  }

}

export class Http401AuthenticatedFailure extends Http401UnauthorizedFailure {

  readonly name: string = 'Http401AuthenticatedFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http401Authenticated', HttpStatus.Unauthorized, args))
  }

}

export class Http401SessionIssue extends Http401UnauthorizedFailure {

  readonly name: string = 'Http401SessionIssue'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http401SessionIssue', HttpStatus.Unauthorized, args))
  }

}

export class Http403ForbiddenFailure extends HttpFailure {

  readonly name: string = 'Http403ForbiddenFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http403Forbidden', HttpStatus.Forbidden, args))
  }

}

export class Http403AccessFailure extends Http403ForbiddenFailure {

  readonly name: string = 'Http403AccessFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http403AccessIssue', HttpStatus.Forbidden, args))
  }

}

export class Http403PermissionFailure extends Http403ForbiddenFailure {

  readonly name: string = 'Http403PermissionFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http403PermissionIssue', HttpStatus.Forbidden, args))
  }

}

export class Http404NotFoundFailure extends HttpFailure {

  readonly name: string = 'Http404NotFoundFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http404NotFound', HttpStatus.NotFound, args))
  }

}

export class Http408RequestTimeoutFailure extends HttpFailure {

  readonly name: string = 'Http408RequestTimeoutFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http408RequestTimeout', HttpStatus.RequestTimeout, args))
  }

}

export class Http409ConflictFailure extends HttpFailure {

  readonly name: string = 'Http409ConflictFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http409Conflict', HttpStatus.Conflict, args))
  }

}

export class Http429TooManyRequestsFailure extends HttpFailure {

  readonly name: string = 'Http429TooManyRequestsFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http429TooManyRequests', HttpStatus.TooManyRequests, args))
  }

}

export class Http500InternalServerErrorFailure extends HttpFailure {

  readonly name: string = 'Http500InternalServerErrorFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http500InternalServerError', HttpStatus.InternalServerError, args))
  }

}

export class Http502BadGatewayFailure extends HttpFailure {

  readonly name: string = 'Http502BadGatewayFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http502BadGateway', HttpStatus.BadGateway, args))
  }

}

export class Http503ServiceUnavailableFailure extends HttpFailure {

  readonly name: string = 'Http503ServiceUnavailableFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http503ServiceUnavailable', HttpStatus.ServiceUnavailable, args))
  }

}

export class Http504GatewayTimeoutFailure extends HttpFailure {

  readonly name: string = 'Http504GatewayTimeoutFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'Http504GatewayTimeout', HttpStatus.GatewayTimeout, args))
  }

}

/**
 * @description A failure of an infrastructure client: a connection or a database.
 */
export class SdkFailure extends FailureInstance {

  readonly name: string = 'SdkFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'SdkIssue', HttpStatus.InternalServerError, args))
  }

}

export class ConnectionFailure extends SdkFailure {

  readonly name: string = 'ConnectionFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'ConnectionIssue', HttpStatus.InternalServerError, args))
  }

}

export class DatabaseFailure extends SdkFailure {

  readonly name: string = 'DatabaseFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'DatabaseIssue', HttpStatus.InternalServerError, args))
  }

}

export class DatabaseSchemaFailure extends DatabaseFailure {

  readonly name: string = 'DatabaseSchemaFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'DatabaseSchemaIssue', HttpStatus.InternalServerError, args))
  }

}

export class DatabaseIndexFailure extends DatabaseFailure {

  readonly name: string = 'DatabaseIndexFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'DatabaseIndexIssue', HttpStatus.InternalServerError, args))
  }

}

export class DatabaseUniqueFailure extends DatabaseFailure {

  readonly name: string = 'DatabaseUniqueFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'DatabaseUniqueIssue', HttpStatus.InternalServerError, args))
  }

}

export class DatabaseQueryFailure extends DatabaseFailure {

  readonly name: string = 'DatabaseQueryFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'DatabaseQueryIssue', HttpStatus.InternalServerError, args))
  }

}

export class DatabaseTransactionFailure extends DatabaseFailure {

  readonly name: string = 'DatabaseTransactionFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'DatabaseTransactionIssue', HttpStatus.InternalServerError, args))
  }

}

/**
 * @description A failure of a cache, lock or rate store (stores feature) that a decorator in shared mode
 * depends on; the store's error is its `cause`.
 */
export class StoreFailure extends SdkFailure {

  readonly name: string = 'StoreFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super(issueArgs(IssueCode, 'StoreIssue', HttpStatus.InternalServerError, args))
  }

}
