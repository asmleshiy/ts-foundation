import { Checkbox } from '../../types'

import { HttpStatus, IssueCode } from './const'
import {
  FailureInstance,
  isFailure,
  Issue,
  issueArgs,
} from './issue'
import {
  BulkFailureArgs,
  BulkFailureOfArgs,
  FailedEntry,
  FailureInstanceConstructorArgs,
  IssueConstructorArgs,
  ValidationArgs,
  ValidationIssue,
} from './types'

/**
 * @description An operation the library declined to run or finish: canceled, aborted, throttled or timed out. The
 * base of the rejects, and a reject built from args, with the `Reject` code, status 500 and its message by default.
 *
 * @example
 *
 * ```ts
 * import { RejectIssue } from '@ts-foundation/core'
 *
 * throw new RejectIssue({ message: 'Nothing to do' })
 *
 * ```
 */
export class RejectIssue extends Issue {

  readonly name: string = 'RejectIssue'

  constructor (args?: Checkbox<IssueConstructorArgs>) {
    super(issueArgs({
      code: IssueCode.Reject,
      http_status: HttpStatus.InternalServerError,
      message: 'Operation rejected',
    }, args))
  }

}

/**
 * @description The caller's `AbortSignal` aborted the call, or `TsFoundation.dispose()` canceled it.
 */
export class OperationCanceledIssue extends RejectIssue {

  readonly name: string = 'OperationCanceledIssue'

  constructor (args?: Checkbox<IssueConstructorArgs>) {
    super(issueArgs({
      code: IssueCode.OperationCanceled,
      http_status: HttpStatus.ServiceUnavailable,
      message: 'Operation canceled',
    }, args))
  }

}

/**
 * @description A `Method.Single({ error: true })` call skipped while another run holds it.
 */
export class OperationAbortedIssue extends RejectIssue {

  readonly name: string = 'OperationAbortedIssue'

  constructor (args?: Checkbox<IssueConstructorArgs>) {
    super(issueArgs({
      code: IssueCode.OperationAborted,
      http_status: HttpStatus.Conflict,
      message: 'Operation aborted',
    }, args))
  }

}

/**
 * @description A `Throttle` or `Concurrency` call that did not start within its `timeout_ms`.
 */
export class OperationThrottledIssue extends RejectIssue {

  readonly name: string = 'OperationThrottledIssue'

  constructor (args?: Checkbox<IssueConstructorArgs>) {
    super(issueArgs({
      code: IssueCode.OperationThrottled,
      http_status: HttpStatus.TooManyRequests,
      message: 'Operation throttled',
    }, args))
  }

}

/**
 * @description A `Method.Timeout` call that did not settle within its `timeout_ms`.
 */
export class OperationTimedOutIssue extends RejectIssue {

  readonly name: string = 'OperationTimedOutIssue'

  constructor (args?: Checkbox<IssueConstructorArgs>) {
    super(issueArgs({
      code: IssueCode.OperationTimedOut,
      http_status: HttpStatus.GatewayTimeout,
      message: 'Operation timed out',
    }, args))
  }

}

/**
 * @description Values that failed validation: `args.issues`, also read as `issues`, lists every problem, each with
 * `code`, `message` and `path`. A subclass may extend its args with more fields.
 */
export class ValidationFailure<T extends ValidationArgs = ValidationArgs> extends FailureInstance<T> {

  readonly name: string = 'ValidationFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Validation,
      http_status: HttpStatus.BadRequest,
      message: 'Validation failed',
    }, args))
  }

  /**
   * @description Every problem found, from `args.issues`; none when the failure was made without them.
   */
  get issues (): ValidationIssue[] {
    return this.args?.issues ?? []
  }

}

const BULK_BRAND: unique symbol = Symbol.for('@ts-foundation/core/bulk-failure')

/**
 * @description Some entries of a batch failed and the others were taken: `args.failed`, also read as `failed`, lists
 * each failed entry by its index in the batch, with an issue of its own. `Method.Split` sends the failed entries again
 * or hands them to `rejected`, by their issues. `BulkFailure.of` builds one from an API's per-entry results.
 *
 * @example
 *
 * ```ts
 * const response = await client.bulk({ operations })
 * const failure = BulkFailure.of({
 *   issueOf: ({ index }) => index.error
 *     ? new UpstreamFailure({ args: { status: index.status }, message: index.error.reason })
 *     : undefined,
 *   results: response.items,
 * })
 *
 * if (failure) throw failure
 * ```
 */
export class BulkFailure<T extends BulkFailureArgs = BulkFailureArgs> extends FailureInstance<T> {

  readonly name: string = 'BulkFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Bulk,
      http_status: HttpStatus.InternalServerError,
      message: 'Bulk failed',
    }, args))
  }

  /**
   * @description The failure of the results `issueOf` gives an issue for, each by its index; `undefined` when every
   * result was taken.
   */
  static of<R> ({ issueOf, results, ...args }: BulkFailureOfArgs<R>): BulkFailure | undefined {
    const failed: FailedEntry[] = []

    results.forEach((result, index) => {
      const issue = issueOf(result, index)

      if (issue !== undefined) failed.push({ index, issue })
    })

    if (failed.length === 0) return undefined

    return new BulkFailure({
      ...args,
      args: { failed },
    })
  }

  /**
   * @description The entries that failed, from `args.failed`; none when the failure was made without them.
   */
  get failed (): FailedEntry[] {
    return this.args?.failed ?? []
  }

}

Object.defineProperty(BulkFailure.prototype, BULK_BRAND, { value: true })

/**
 * @description `value` is a `BulkFailure`, also one created by another copy of the package.
 */
export const isBulkFailure = (value: unknown): value is BulkFailure => isFailure(value)
  && BULK_BRAND in value
  && value[BULK_BRAND] === true

/**
 * @description A result that is `null` or `undefined` where a value is required.
 */
export class NilResultFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'NilResultFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.NilResult,
      http_status: HttpStatus.InternalServerError,
      message: 'Nil result',
    }, args))
  }

}

/**
 * @description A value that does not meet a condition.
 */
export class ConditionFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'ConditionFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Condition,
      http_status: HttpStatus.InternalServerError,
      message: 'Condition not met',
    }, args))
  }

}

/**
 * @description What the caller asked for does not exist.
 */
export class NotFoundFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'NotFoundFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.NotFound,
      http_status: HttpStatus.NotFound,
      message: 'Not found',
    }, args))
  }

}

/**
 * @description What the caller asked for conflicts with the current state, such as a record that already exists.
 */
export class ConflictFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'ConflictFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Conflict,
      http_status: HttpStatus.Conflict,
      message: 'Conflict',
    }, args))
  }

}

/**
 * @description An empty value where one with content is required.
 */
export class EmptyFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'EmptyFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Empty,
      http_status: HttpStatus.InternalServerError,
      message: 'Empty value',
    }, args))
  }

}

/**
 * @description A failure of the code itself, not of its input.
 */
export class RuntimeFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'RuntimeFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Runtime,
      http_status: HttpStatus.InternalServerError,
      message: 'Runtime failure',
    }, args))
  }

}

/**
 * @description A value of the wrong type given to the library, such as a decorator option.
 */
export class TypeFailure<T extends object = object> extends RuntimeFailure<T> {

  readonly name: string = 'TypeFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Type,
      http_status: HttpStatus.InternalServerError,
      message: 'Type mismatch',
    }, args))
  }

}

/**
 * @description The caller is not authenticated: no credentials, or ones that do not hold.
 */
export class UnauthorizedFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'UnauthorizedFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Unauthorized,
      http_status: HttpStatus.Unauthorized,
      message: 'Unauthorized',
    }, args))
  }

}

/**
 * @description The caller is authenticated but may not do this.
 */
export class ForbiddenFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'ForbiddenFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Forbidden,
      http_status: HttpStatus.Forbidden,
      message: 'Forbidden',
    }, args))
  }

}

/**
 * @description A service this one calls answered with an error; its status is in `args.status`, never the caller's.
 */
export class UpstreamFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'UpstreamFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Upstream,
      http_status: HttpStatus.BadGateway,
      message: 'Upstream failed',
    }, args))
  }

}

/**
 * @description A service this one calls is unavailable or rate limits it (503, 429).
 */
export class UpstreamUnavailableFailure<T extends object = object> extends UpstreamFailure<T> {

  readonly name: string = 'UpstreamUnavailableFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.UpstreamUnavailable,
      http_status: HttpStatus.ServiceUnavailable,
      message: 'Upstream unavailable',
    }, args))
  }

}

/**
 * @description A service this one calls timed out (504, 408).
 */
export class UpstreamTimeoutFailure<T extends object = object> extends UpstreamFailure<T> {

  readonly name: string = 'UpstreamTimeoutFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.UpstreamTimeout,
      http_status: HttpStatus.GatewayTimeout,
      message: 'Upstream timed out',
    }, args))
  }

}

/**
 * @description A connection to a dependency failed: refused, lost or timed out, with no response.
 */
export class ConnectionFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'ConnectionFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Connection,
      http_status: HttpStatus.ServiceUnavailable,
      message: 'Connection failed',
    }, args))
  }

}

/**
 * @description A database error the caller cannot act on; its kind, if any, goes in `args`.
 */
export class DatabaseFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'DatabaseFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Database,
      http_status: HttpStatus.InternalServerError,
      message: 'Database failure',
    }, args))
  }

}

/**
 * @description A failure of a store a decorator in shared mode depends on; the store's error is its `cause`.
 */
export class StoreFailure<T extends object = object> extends FailureInstance<T> {

  readonly name: string = 'StoreFailure'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Store,
      http_status: HttpStatus.InternalServerError,
      message: 'Store failure',
    }, args))
  }

}
