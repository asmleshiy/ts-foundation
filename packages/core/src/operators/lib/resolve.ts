import {
  FailureInstance,
  isIssue,
  Issue,
} from '../../exceptions'

import { isCanceled, messageOf } from './caught'

/**
 * @description Helpers for promise chains and `catch` blocks: turn anything caught into an issue, rethrow it as one,
 * or let a canceled operation end quietly.
 *
 * @example
 *
 * ```ts
 * import { Resolve } from '@ts-foundation/core'
 *
 * await sync()
 *   .then(Resolve.asVoid)
 *   .catch(Resolve.canceledOrThrow)
 *
 * try {
 *   await sync()
 * }
 * catch (e) {
 *   Resolve.throwIssue(e)
 * }
 * ```
 */
export abstract class Resolve {

  /**
   * @description Drops a result: `.then(Resolve.asVoid)`.
   */
  static asVoid = (): void => {}

  /**
   * @description An issue as is, a cancel included; anything else as a `FailureInstance` with its message, keeping it
   * as `cause`. `Output.fromError` differs: it gives an empty output for a cancel and wraps an issue that is not a
   * failure.
   */
  static toIssue = (e: unknown): Issue => {
    if (isIssue(e)) return e

    return new FailureInstance({
      message: messageOf(e),
      cause: e,
    })
  }

  /**
   * @description Throws `Resolve.toIssue(e)`.
   */
  static throwIssue = (e: unknown): never => {
    throw Resolve.toIssue(e)
  }

  /**
   * @description Returns on an `OperationCanceledIssue`; throws anything else as `Resolve.toIssue(e)`.
   */
  static canceledOrThrow = (e: unknown): void | never => {
    if (isCanceled(e)) return

    Resolve.throwIssue(e)
  }

}
