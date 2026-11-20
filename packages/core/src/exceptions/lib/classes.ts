import { Checkbox } from '../../types'

import { HttpStatus, IssueCode } from './const'
import {
  FailureInstance,
  issueArgs,
  IssueInstance,
} from './issue'
import {
  FailureInstanceConstructorArgs,
  IssueInstanceConstructorArgs,
  ValidationArgs,
  ValidationIssue,
} from './types'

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
export class CommonFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'CommonFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'CommonIssue', HttpStatus.InternalServerError, args))
  }

}

export class InvalidFailure<T extends object = object> extends CommonFailure<T> {

  readonly name: string = 'InvalidFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Invalid', HttpStatus.InternalServerError, args))
  }

}

/**
 * @description Values that failed validation: `args.issues`, also read as `issues`, lists every problem, each with
 * `code`, `message` and `path`. A subclass may extend its args with more fields.
 */
export class ValidationFailure<T extends ValidationArgs = ValidationArgs> extends InvalidFailure<T> {

  readonly name: string = 'ValidationFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Validation', HttpStatus.InternalServerError, args))
  }

  /**
   * @description Every problem found, from `args.issues`; none when the failure was made without them.
   */
  get issues (): ValidationIssue[] {
    return this.args?.issues ?? []
  }

}

export class NilResultFailure<T extends object = object> extends CommonFailure<T> {

  readonly name: string = 'NilResultFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'NilResult', HttpStatus.InternalServerError, args))
  }

}

export class ConditionFailure<T extends object = object> extends CommonFailure<T> {

  readonly name: string = 'ConditionFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'ConditionIssue', HttpStatus.InternalServerError, args))
  }

}

export class NotFoundFailure<T extends object = object> extends CommonFailure<T> {

  readonly name: string = 'NotFoundFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'NotFound', HttpStatus.InternalServerError, args))
  }

}

export class ExistsFailure<T extends object = object> extends CommonFailure<T> {

  readonly name: string = 'ExistsFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Exists', HttpStatus.InternalServerError, args))
  }

}

export class EmptyFailure<T extends object = object> extends CommonFailure<T> {

  readonly name: string = 'EmptyFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Empty', HttpStatus.InternalServerError, args))
  }

}

export class EmptyStringFailure<T extends object = object> extends CommonFailure<T> {

  readonly name: string = 'EmptyStringFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'EmptyString', HttpStatus.InternalServerError, args))
  }

}

export class EmptyArrayFailure<T extends object = object> extends CommonFailure<T> {

  readonly name: string = 'EmptyArrayFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'EmptyArray', HttpStatus.InternalServerError, args))
  }

}

export class EmptyObjectFailure<T extends object = object> extends CommonFailure<T> {

  readonly name: string = 'EmptyObjectFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'EmptyObject', HttpStatus.InternalServerError, args))
  }

}

export class RuntimeFailure<T extends object = object> extends CommonFailure<T> {

  readonly name: string = 'RuntimeFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'RuntimeIssue', HttpStatus.InternalServerError, args))
  }

}

export class TypeFailure<T extends object = object> extends RuntimeFailure<T> {

  readonly name: string = 'TypeFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'TypeIssue', HttpStatus.InternalServerError, args))
  }

}

/**
 * @description A failure of an HTTP request or response; `http_status` is the status to answer with.
 */
export class HttpFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'HttpFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'HttpIssue', HttpStatus.InternalServerError, args))
  }

}

export class Http400BadRequestFailure<T extends object = object> extends HttpFailure<T> {

  readonly name: string = 'Http400BadRequestFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http400BadRequest', HttpStatus.BadRequest, args))
  }

}

export class Http400ValidationFailure<T extends object = object> extends Http400BadRequestFailure<T> {

  readonly name: string = 'Http400ValidationFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http400ValidationIssue', HttpStatus.BadRequest, args))
  }

}

export class Http401UnauthorizedFailure<T extends object = object> extends HttpFailure<T> {

  readonly name: string = 'Http401UnauthorizedFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http401Unauthorized', HttpStatus.Unauthorized, args))
  }

}

export class Http401ApiKeyFailure<T extends object = object> extends Http401UnauthorizedFailure<T> {

  readonly name: string = 'Http401ApiKeyFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http401ApiKeyIssue', HttpStatus.Unauthorized, args))
  }

}

export class Http401OAuthFailure<T extends object = object> extends Http401UnauthorizedFailure<T> {

  readonly name: string = 'Http401OAuthFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http401OAuthIssue', HttpStatus.Unauthorized, args))
  }

}

export class Http401BearerFailure<T extends object = object> extends Http401UnauthorizedFailure<T> {

  readonly name: string = 'Http401BearerFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http401BearerIssue', HttpStatus.Unauthorized, args))
  }

}

export class Http401BasicFailure<T extends object = object> extends Http401UnauthorizedFailure<T> {

  readonly name: string = 'Http401BasicFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http401BasicIssue', HttpStatus.Unauthorized, args))
  }

}

export class Http401TokenFailure<T extends object = object> extends Http401UnauthorizedFailure<T> {

  readonly name: string = 'Http401TokenFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http401TokenIssue', HttpStatus.Unauthorized, args))
  }

}

export class Http401InvalidCredentialsFailure<T extends object = object> extends Http401UnauthorizedFailure<T> {

  readonly name: string = 'Http401InvalidCredentialsFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http401InvalidCredentials', HttpStatus.Unauthorized, args))
  }

}

export class Http401ExistsFailure<T extends object = object> extends Http401UnauthorizedFailure<T> {

  readonly name: string = 'Http401ExistsFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http401Exists', HttpStatus.Unauthorized, args))
  }

}

export class Http401NotExistsFailure<T extends object = object> extends Http401UnauthorizedFailure<T> {

  readonly name: string = 'Http401NotExistsFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http401NotExists', HttpStatus.Unauthorized, args))
  }

}

export class Http401BlockedFailure<T extends object = object> extends Http401UnauthorizedFailure<T> {

  readonly name: string = 'Http401BlockedFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http401Blocked', HttpStatus.Unauthorized, args))
  }

}

export class Http401AuthenticatedFailure<T extends object = object> extends Http401UnauthorizedFailure<T> {

  readonly name: string = 'Http401AuthenticatedFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http401Authenticated', HttpStatus.Unauthorized, args))
  }

}

export class Http401SessionIssue<T extends object = object> extends Http401UnauthorizedFailure<T> {

  readonly name: string = 'Http401SessionIssue'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http401SessionIssue', HttpStatus.Unauthorized, args))
  }

}

export class Http403ForbiddenFailure<T extends object = object> extends HttpFailure<T> {

  readonly name: string = 'Http403ForbiddenFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http403Forbidden', HttpStatus.Forbidden, args))
  }

}

export class Http403AccessFailure<T extends object = object> extends Http403ForbiddenFailure<T> {

  readonly name: string = 'Http403AccessFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http403AccessIssue', HttpStatus.Forbidden, args))
  }

}

export class Http403PermissionFailure<T extends object = object> extends Http403ForbiddenFailure<T> {

  readonly name: string = 'Http403PermissionFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http403PermissionIssue', HttpStatus.Forbidden, args))
  }

}

export class Http404NotFoundFailure<T extends object = object> extends HttpFailure<T> {

  readonly name: string = 'Http404NotFoundFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http404NotFound', HttpStatus.NotFound, args))
  }

}

export class Http408RequestTimeoutFailure<T extends object = object> extends HttpFailure<T> {

  readonly name: string = 'Http408RequestTimeoutFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http408RequestTimeout', HttpStatus.RequestTimeout, args))
  }

}

export class Http409ConflictFailure<T extends object = object> extends HttpFailure<T> {

  readonly name: string = 'Http409ConflictFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http409Conflict', HttpStatus.Conflict, args))
  }

}

export class Http429TooManyRequestsFailure<T extends object = object> extends HttpFailure<T> {

  readonly name: string = 'Http429TooManyRequestsFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http429TooManyRequests', HttpStatus.TooManyRequests, args))
  }

}

export class Http500InternalServerErrorFailure<T extends object = object> extends HttpFailure<T> {

  readonly name: string = 'Http500InternalServerErrorFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http500InternalServerError', HttpStatus.InternalServerError, args))
  }

}

export class Http502BadGatewayFailure<T extends object = object> extends HttpFailure<T> {

  readonly name: string = 'Http502BadGatewayFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http502BadGateway', HttpStatus.BadGateway, args))
  }

}

export class Http503ServiceUnavailableFailure<T extends object = object> extends HttpFailure<T> {

  readonly name: string = 'Http503ServiceUnavailableFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http503ServiceUnavailable', HttpStatus.ServiceUnavailable, args))
  }

}

export class Http504GatewayTimeoutFailure<T extends object = object> extends HttpFailure<T> {

  readonly name: string = 'Http504GatewayTimeoutFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'Http504GatewayTimeout', HttpStatus.GatewayTimeout, args))
  }

}

/**
 * @description A failure of an infrastructure client: a connection or a database.
 */
export class SdkFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'SdkFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'SdkIssue', HttpStatus.InternalServerError, args))
  }

}

export class ConnectionFailure<T extends object = object> extends SdkFailure<T> {

  readonly name: string = 'ConnectionFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'ConnectionIssue', HttpStatus.InternalServerError, args))
  }

}

export class DatabaseFailure<T extends object = object> extends SdkFailure<T> {

  readonly name: string = 'DatabaseFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'DatabaseIssue', HttpStatus.InternalServerError, args))
  }

}

export class DatabaseSchemaFailure<T extends object = object> extends DatabaseFailure<T> {

  readonly name: string = 'DatabaseSchemaFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'DatabaseSchemaIssue', HttpStatus.InternalServerError, args))
  }

}

export class DatabaseIndexFailure<T extends object = object> extends DatabaseFailure<T> {

  readonly name: string = 'DatabaseIndexFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'DatabaseIndexIssue', HttpStatus.InternalServerError, args))
  }

}

export class DatabaseUniqueFailure<T extends object = object> extends DatabaseFailure<T> {

  readonly name: string = 'DatabaseUniqueFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'DatabaseUniqueIssue', HttpStatus.InternalServerError, args))
  }

}

export class DatabaseQueryFailure<T extends object = object> extends DatabaseFailure<T> {

  readonly name: string = 'DatabaseQueryFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'DatabaseQueryIssue', HttpStatus.InternalServerError, args))
  }

}

export class DatabaseTransactionFailure<T extends object = object> extends DatabaseFailure<T> {

  readonly name: string = 'DatabaseTransactionFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'DatabaseTransactionIssue', HttpStatus.InternalServerError, args))
  }

}

/**
 * @description A failure of a cache, lock or rate store (stores feature) that a decorator in shared mode
 * depends on; the store's error is its `cause`.
 */
export class StoreFailure<T extends object = object> extends SdkFailure<T> {

  readonly name: string = 'StoreFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs(IssueCode, 'StoreIssue', HttpStatus.InternalServerError, args))
  }

}
