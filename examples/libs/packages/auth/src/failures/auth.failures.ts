import type { FailureInstanceConstructorArgs } from '@ts-foundation/core/exceptions'
import {
  ForbiddenFailure,
  HttpStatus,
  issueArgs,
  UnauthorizedFailure,
} from '@ts-foundation/core/exceptions'
import type { Checkbox } from '@ts-foundation/core/types'

import { AuthIssueCode } from '../enums/auth-issue-code.enum'

/**
 * @description A request whose API key is missing, unknown or revoked.
 */
export class ApiKeyFailure<T extends object = object> extends UnauthorizedFailure<T> {

  readonly name: string = 'ApiKeyFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: AuthIssueCode.ApiKey,
      http_status: HttpStatus.Unauthorized,
      message: 'API key rejected',
    }, args))
  }

}

/**
 * @description A request whose session token is missing, unknown, expired or revoked.
 */
export class SessionFailure<T extends object = object> extends UnauthorizedFailure<T> {

  readonly name: string = 'SessionFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: AuthIssueCode.Session,
      http_status: HttpStatus.Unauthorized,
      message: 'Session rejected',
    }, args))
  }

}

/**
 * @description A caller whose role does not allow what it asked for.
 */
export class PermissionFailure<T extends object = object> extends ForbiddenFailure<T> {

  readonly name: string = 'PermissionFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: AuthIssueCode.Permission,
      http_status: HttpStatus.Forbidden,
      message: 'Permission denied',
    }, args))
  }

}
