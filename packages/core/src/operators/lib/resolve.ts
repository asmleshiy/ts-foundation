import {
  FailureInstance,
  isIssue,
  Issue,
} from '../../exceptions'

import { isCanceled, messageOf } from './caught'

/**
 * @description Helpers for promise chains and `catch` blocks: turn anything caught into an issue, swallow a
 * canceled operation, or rethrow.
 *
 * @example
 *
 * ```ts
 * import { Resolve } from '@ts-foundation/core'
 *
 * await sync()
 *   .then(Resolve.asVoid)
 *   .catch(Resolve.canceledOrThrowError)
 *
 * ```
 */
export abstract class Resolve {

  /**
   * @description Drops a result: `.then(Resolve.asVoid)`.
   */
  static asVoid = (): void => {}

  /**
   * @description Drops a result as `undefined`: `.then(Resolve.asUndefined)`.
   */
  static asUndefined = (): undefined => undefined

  /**
   * @description An issue as is; anything else as a `FailureInstance` with its message, keeping it as `cause`.
   */
  static fromError = (e: unknown): Issue => {
    if (isIssue(e)) return e

    return new FailureInstance({
      message: messageOf(e),
      cause: e,
    })
  }

  /**
   * @description Throws `Resolve.fromError(e)`.
   */
  static throwError = (e: unknown): never => {
    throw Resolve.fromError(e)
  }

  /**
   * @description Swallows an `OperationCanceledIssue`; throws anything else as `Resolve.fromError(e)`.
   */
  static canceledOrThrowError = (e: unknown): void | never => {
    if (isCanceled(e)) return

    Resolve.throwError(e)
  }

}
