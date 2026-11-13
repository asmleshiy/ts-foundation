import { snakecase as bp } from '@ts-foundation/blueprints'

import {
  Blueprint,
  Checkbox,
  Subtract,
} from '../../types'

import {
  HTTP_STATUS,
  ISSUE_CODE,
  ISSUE_METADATA,
} from './const'
import {
  Failure,
  FailureInstanceConstructorArgs,
  Issue,
  IssueInstanceConstructorArgs,
} from './types'

const enumEntry = (
  code: string,
): [message: string, code: string] => {

  return Object
    .entries(ISSUE_CODE)
    .find(([, value]) => value === code) as [string, string]
}

export class NeverError extends Error {

  constructor (value: never) {
    super(`Unreachable statement: ${ value }`)
  }

}

//#region Abstracts

export abstract class BaseIssue extends Error implements Readonly<Issue> {

  abstract readonly name: string
  abstract readonly message: string
  abstract readonly code: string
  abstract readonly http_status: number | undefined
  abstract readonly [ISSUE_METADATA]: Record<string, unknown>

  protected constructor () {
    super()

    type TEntry = Subtract<
      & bp.Name
      , Issue
    >

    Object.assign(this, {
      message: undefined,
      code: undefined,
      http_status: undefined,
    } satisfies Blueprint<TEntry>)
  }

  protected assign <T extends object> (args: T) {
    for (const key in this) {
      if (key === 'name') continue
      if (key in args) {
        this[key] = (args as any)[key]
      }
    }
  }

}

export abstract class FailureIssue extends BaseIssue implements Readonly<Failure> {

  abstract readonly sender: string | undefined
  abstract readonly method: string | undefined
  abstract readonly http_status: number | undefined
  abstract readonly args: object | undefined

  protected constructor () {
    super()

    type TEntry = Subtract<
      & Issue
      , Failure
    >

    Object.assign(this, {
      method: undefined,
      sender: undefined,
      args: undefined,
    } satisfies Blueprint<TEntry>)
  }

}

//#endregion

//#region Instances

export class IssueInstance extends BaseIssue {

  readonly name: string = IssueInstance.name
  readonly [ISSUE_METADATA]: Record<string, unknown> = {}

  readonly message: string
  readonly code: string
  readonly http_status: number | undefined
  constructor (args?: Checkbox<IssueInstanceConstructorArgs>) {
    super()

    const [message, code] = enumEntry(ISSUE_CODE.RejectIssue)

    this.assign<IssueInstanceConstructorArgs>({ code, message, ...args })
  }

}

export class FailureInstance extends FailureIssue {

  readonly name: string = FailureInstance.name
  readonly [ISSUE_METADATA]: Record<string, unknown> = {}

  readonly message: string
  readonly code: string
  readonly sender: string | undefined
  readonly method: string | undefined
  readonly http_status: number | undefined
  readonly args: object | undefined

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
    super()

    const [message, code] = enumEntry(ISSUE_CODE.RejectIssue)

    this.assign<FailureInstanceConstructorArgs>({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

//#endregion

export class RejectIssue extends IssueInstance {

  readonly name: string = RejectIssue.name

  constructor (args?: Checkbox<IssueInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.RejectIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

//#region RejectIssues

export class OperationFailedIssue extends RejectIssue {

  readonly name: string = OperationFailedIssue.name

  constructor (args?: Checkbox<IssueInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.OperationFailed)

    super({
      code,
      message,
      http_status: HTTP_STATUS.BadRequest,
      ...args,
    })
  }

}

export class OperationCanceledIssue extends RejectIssue {

  readonly name: string = OperationCanceledIssue.name

  constructor (args?: Checkbox<IssueInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.OperationCanceled)

    super({
      code,
      message,
      http_status: HTTP_STATUS.BadRequest,
      ...args,
    })
  }

}

export class OperationAbortedIssue extends RejectIssue {

  readonly name: string = OperationAbortedIssue.name

  constructor (args?: Checkbox<IssueInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.OperationAborted)

    super({
      code,
      message,
      http_status: HTTP_STATUS.BadRequest,
      ...args,
    })
  }

}

export class OperationThrottledIssue extends RejectIssue {

  readonly name: string = OperationThrottledIssue.name

  constructor (args?: Checkbox<IssueInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.OperationThrottled)

    super({
      code,
      message,
      http_status: HTTP_STATUS.TooManyRequests,
      ...args,
    })
  }

}

//#endregion

export class CommonFailure extends FailureInstance {

  readonly name: string = CommonFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.CommonIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

//#region CommonFailures

export class InvalidFailure extends CommonFailure {

  readonly name: string = InvalidFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Invalid)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class NilResultFailure extends CommonFailure {

  readonly name: string = NilResultFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.NilResult)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class ConditionFailure extends CommonFailure {

  readonly name: string = ConditionFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.ConditionIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class NotFoundFailure extends CommonFailure {

  readonly name: string = NotFoundFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.NotFound)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class ExistsFailure extends CommonFailure {

  readonly name: string = ExistsFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Exists)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class EmptyFailure extends CommonFailure {

  readonly name: string = EmptyFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Empty)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class EmptyStringFailure extends CommonFailure {

  readonly name: string = EmptyStringFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.EmptyString)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class EmptyArrayFailure extends CommonFailure {

  readonly name: string = EmptyArrayFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.EmptyArray)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class EmptyObjectFailure extends CommonFailure {

  readonly name: string = EmptyObjectFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.EmptyObject)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

//#endregion

export class HttpFailure extends FailureInstance {

  readonly name: string = HttpFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.HttpIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

//#region Http:400

export class Http400BadRequestFailure extends HttpFailure {

  readonly name: string = Http400BadRequestFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http400BadRequest)

    super({
      code,
      message,
      http_status: HTTP_STATUS.BadRequest,
      ...args,
    })
  }

}

export class Http400ValidationFailure extends Http400BadRequestFailure {

  readonly name: string = Http400ValidationFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http400ValidationIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.BadRequest,
      ...args,
    })
  }

}

//#endregion

//#region Http:401

export class Http401UnauthorizedFailure extends HttpFailure {

  readonly name: string = Http401UnauthorizedFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http401Unauthorized)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Unauthorized,
      ...args,
    })
  }

}

export class Http401ApiKeyFailure extends Http401UnauthorizedFailure {

  readonly name: string = Http401ApiKeyFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http401ApiKeyIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Unauthorized,
      ...args,
    })
  }

}

export class Http401OAuthFailure extends Http401UnauthorizedFailure {

  readonly name: string = Http401OAuthFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http401OAuthIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Unauthorized,
      ...args,
    })
  }

}

export class Http401BearerFailure extends Http401UnauthorizedFailure {

  readonly name: string = Http401BearerFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http401BearerIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Unauthorized,
      ...args,
    })
  }

}

export class Http401BasicFailure extends Http401UnauthorizedFailure {

  readonly name: string = Http401BasicFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http401BasicIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Unauthorized,
      ...args,
    })
  }

}

export class Http401TokenFailure extends Http401UnauthorizedFailure {

  readonly name: string = Http401TokenFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http401TokenIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Unauthorized,
      ...args,
    })
  }

}

export class Http401InvalidCredentialsFailure extends Http401UnauthorizedFailure {

  readonly name: string = Http401InvalidCredentialsFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http401InvalidCredentials)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Unauthorized,
      ...args,
    })
  }

}

export class Http401ExistsFailure extends Http401UnauthorizedFailure {

  readonly name: string = Http401ExistsFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http401Exists)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Unauthorized,
      ...args,
    })
  }

}

export class Http401NotExistsFailure extends Http401UnauthorizedFailure {

  readonly name: string = Http401NotExistsFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http401NotExists)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Unauthorized,
      ...args,
    })
  }

}

export class Http401BlockedFailure extends Http401UnauthorizedFailure {

  readonly name: string = Http401BlockedFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http401Blocked)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Unauthorized,
      ...args,
    })
  }

}

export class Http401AuthenticatedFailure extends Http401UnauthorizedFailure {

  readonly name: string = Http401AuthenticatedFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http401Authenticated)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Unauthorized,
      ...args,
    })
  }

}

export class Http401SessionIssue extends Http401UnauthorizedFailure {

  readonly name: string = Http401SessionIssue.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http401SessionIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Unauthorized,
      ...args,
    })
  }

}

//#endregion

//#region Http:403

export class Http403ForbiddenFailure extends HttpFailure {

  readonly name: string = Http403ForbiddenFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http403Forbidden)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Forbidden,
      ...args,
    })
  }

}

export class Http403AccessFailure extends Http403ForbiddenFailure {

  readonly name: string = Http403AccessFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http403AccessIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Forbidden,
      ...args,
    })
  }

}

export class Http403PermissionFailure extends Http403ForbiddenFailure {

  readonly name: string = Http403PermissionFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http403PermissionIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.Forbidden,
      ...args,
    })
  }

}

//#endregion

//#region Http:404

export class Http404NotFoundFailure extends HttpFailure {

  readonly name: string = Http404NotFoundFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http404NotFound)

    super({
      code,
      message,
      http_status: HTTP_STATUS.NotFound,
      ...args,
    })
  }

}

//#endregion

//#region Http:408

export class Http408RequestTimeoutFailure extends HttpFailure {

  readonly name: string = Http408RequestTimeoutFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http408RequestTimeout)

    super({
      code,
      message,
      http_status: HTTP_STATUS.RequestTimeout,
      ...args,
    })
  }

}

//#endregion

//#region Http:500

export class Http500InternalServerErrorFailure extends HttpFailure {

  readonly name: string = Http500InternalServerErrorFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.Http500InternalServerError)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

//#endregion

export class SdkFailure extends FailureInstance {

  readonly name: string = SdkFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.SdkIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

//#region Sdk

export class ConnectionFailure extends SdkFailure {

  readonly name: string = ConnectionFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.ConnectionIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class DatabaseFailure extends SdkFailure {

  readonly name: string = DatabaseFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.DatabaseIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class DatabaseSchemaFailure extends DatabaseFailure {

  readonly name: string = DatabaseSchemaFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.DatabaseSchemaIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class DatabaseIndexFailure extends DatabaseFailure {

  readonly name: string = DatabaseIndexFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.DatabaseIndexIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class DatabaseUniqueFailure extends DatabaseFailure {

  readonly name: string = DatabaseUniqueFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.DatabaseUniqueIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class DatabaseQueryFailure extends DatabaseFailure {

  readonly name: string = DatabaseQueryFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.DatabaseQueryIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

export class DatabaseTransactionFailure extends DatabaseFailure {

  readonly name: string = DatabaseTransactionFailure.name

  constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {

    const [message, code] = enumEntry(ISSUE_CODE.DatabaseTransactionIssue)

    super({
      code,
      message,
      http_status: HTTP_STATUS.InternalServerError,
      ...args,
    })
  }

}

//#endregion
