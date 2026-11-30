import { Checkbox, Combine } from '../../types'

import { HttpStatus, IssueCode } from './const'
import { isReported } from './reported'
import {
  FailureInstanceConstructorArgs,
  IssueDefaults,
  IssueInstanceConstructorArgs,
  TFailure,
  TIssue,
} from './types'

const ISSUE_BRAND: unique symbol = Symbol.for('@ts-foundation/core/issue')

const FAILURE_BRAND: unique symbol = Symbol.for('@ts-foundation/core/failure')

type IssueArgs<T extends object> = Combine<
  & IssueDefaults
  & FailureInstanceConstructorArgs<T>
>

const withoutUndefined = <T extends object> (value: FailureInstanceConstructorArgs<T> | undefined): FailureInstanceConstructorArgs<T> => {

  return Object.fromEntries(
    Object
      .entries(value ?? {})
      .filter(([, field]) => field !== undefined),
  )
}

/**
 * @description Constructor args of an issue class: the class's own `defaults`, overridden by every field of `args`
 * that is not `undefined`.
 *
 * @example
 *
 * ```ts
 * import { Checkbox, FailureInstance, FailureInstanceConstructorArgs, HttpStatus, issueArgs } from '@ts-foundation/core'
 *
 * import { AppIssueCode } from './codes'
 *
 * export class PaymentDeclinedFailure extends FailureInstance {
 *
 *   readonly name: string = 'PaymentDeclinedFailure'
 *
 *   constructor (args?: Checkbox<FailureInstanceConstructorArgs>) {
 *     super(issueArgs({
 *       code: AppIssueCode.PaymentDeclined,
 *       http_status: HttpStatus.PaymentRequired,
 *       message: 'Payment declined',
 *     }, args))
 *   }
 *
 * }
 *
 * ```
 */
export const issueArgs = <T extends object = object>(
  defaults: IssueDefaults,
  args?: FailureInstanceConstructorArgs<T>,
): IssueArgs<T> => {

  return {
    ...defaults,
    ...withoutUndefined(args),
  }
}

/**
 * @description `value` is an issue. Unlike `instanceof Issue`, it also recognizes issues created by another copy
 * of the package, such as its ESM and CJS builds loaded side by side.
 *
 * @example
 *
 * ```ts
 * import { isIssue } from '@ts-foundation/core'
 *
 * try {
 *   await run()
 * } catch (e) {
 *   if (isIssue(e)) console.log(e.code)
 * }
 *
 * ```
 */
export const isIssue = (value: unknown): value is Issue => {

  return typeof value === 'object'
    && value !== null
    && ISSUE_BRAND in value
    && value[ISSUE_BRAND] === true
}

/**
 * @description `value` is a failure. Unlike `instanceof Failure`, it also recognizes failures created by another
 * copy of the package.
 *
 * @example
 *
 * ```ts
 * import { isFailure } from '@ts-foundation/core'
 *
 * if (isFailure(e)) console.log(e.sender, e.method)
 *
 * ```
 */
export const isFailure = (value: unknown): value is Failure => {

  return isIssue(value)
    && FAILURE_BRAND in value
    && value[FAILURE_BRAND] === true
}

/**
 * @description Thrown from the `default` branch of an exhaustive `switch`; the argument must be `never`.
 *
 * @example
 *
 * ```ts
 * import { NeverError } from '@ts-foundation/core'
 *
 * switch (kind) {
 *   case 'a': return 1
 *   case 'b': return 2
 *   default: throw new NeverError(kind)
 * }
 *
 * ```
 */
export class NeverError extends Error {

  readonly name: string = 'NeverError'

  constructor (value: never) {
    super(`Unreachable statement: ${ String(value) }`)
  }

}

/**
 * @description The base of every issue: an `Error` with a `code` and an `http_status`. A `cause` passed to the
 * constructor is kept as the error's `cause`, with its stack.
 */
export abstract class Issue extends Error implements Readonly<TIssue> {

  abstract readonly name: string

  declare readonly message: string
  declare readonly code: string
  declare readonly http_status: number | undefined

  protected constructor ({ cause, code, http_status, message }: IssueInstanceConstructorArgs) {
    super(undefined, cause === undefined ? undefined : { cause })

    Object.assign(this, {
      message,
      code,
      http_status,
    })
  }

  /**
   * @description `true` once the issue is reported to a logger, by `Method.TryCatch` or `markReported`; read from a set
   * shared by every copy of the package, so it is neither in the issue's JSON nor among its own fields.
   */
  get reported (): boolean {
    return isReported(this)
  }

}

Object.defineProperty(Issue.prototype, ISSUE_BRAND, { value: true })

/**
 * @description The base of every failure: an issue that also says where it happened (`sender`, `method`) and with
 * which input (`args`, of type `T`).
 */
export abstract class Failure<T extends object = object> extends Issue implements Readonly<TFailure<T>> {

  declare readonly sender: string | undefined
  declare readonly method: string | undefined
  declare readonly args: T | undefined

  protected constructor (args: FailureInstanceConstructorArgs<T>) {
    super(args)

    Object.assign(this, {
      method: args.method,
      sender: args.sender,
      args: args.args,
    })
  }

}

Object.defineProperty(Failure.prototype, FAILURE_BRAND, { value: true })

/**
 * @description A concrete issue built from args; defaults to the `Reject` code and its message.
 *
 * @example
 *
 * ```ts
 * import { IssueInstance } from '@ts-foundation/core'
 *
 * throw new IssueInstance({ message: 'Nothing to do' })
 *
 * ```
 */
export class IssueInstance extends Issue {

  readonly name: string = 'IssueInstance'

  constructor (args?: Checkbox<IssueInstanceConstructorArgs>) {
    super(issueArgs({
      code: IssueCode.Reject,
      http_status: undefined,
      message: 'Operation rejected',
    }, args))
  }

}

/**
 * @description A concrete failure built from args; defaults to the `Reject` code and its message, and status 500.
 *
 * @example
 *
 * ```ts
 * import { FailureInstance } from '@ts-foundation/core'
 *
 * throw new FailureInstance({ message: e.message, cause: e, sender: 'UserRepository', method: 'find' })
 *
 * ```
 */
export class FailureInstance<T extends object = object> extends Failure<T> {

  readonly name: string = 'FailureInstance'

  constructor (args?: Checkbox<FailureInstanceConstructorArgs<T>>) {
    super(issueArgs({
      code: IssueCode.Reject,
      http_status: HttpStatus.InternalServerError,
      message: 'Operation rejected',
    }, args))
  }

}
