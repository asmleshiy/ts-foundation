import {
  Failure,
  FailureInstance,
  isFailure,
  isIssue,
  Issue,
  OperationCanceledIssue,
  RuntimeFailure,
} from '../../exceptions'

import { isCanceled, messageOf } from './caught'

/**
 * @description What an output holds: a result, a failure, both, or a cancel; never nothing.
 */
type OutputArgs<T> =
  | {
    cancel?: undefined
    failure?: Failure | undefined
    result: T
  }
  | {
    cancel?: undefined
    failure: Failure
    result?: T | undefined
  }
  | {
    cancel: Issue
    failure?: undefined
    result?: undefined
  }

/**
 * @description `Output.wrap`: fits `ReturnWrap` of `Method.Return` by shape, so operators does not import decorators.
 */
export type OutputWrap = {
  readonly get: (output: Output<any>) => any
  readonly set: (value: any) => Output<any>
}

const undefinedOrThrow = ({ cancel, failure }: Output<unknown>): undefined | never => {
  if (cancel) throw cancel

  if (failure) throw failure

  return undefined
}

/**
 * @description A result or a failure, for code that returns a failure instead of throwing it; an output may hold both
 * (a found entity with the failure it causes), or a cancel, which the unwrappers rethrow as caught. Built from
 * `from`, `empty`, `failure`, `canceled` or `fromError`, or from the constructor, which refuses an output holding
 * nothing.
 *
 * @example
 *
 * ```ts
 * import { Out, Output } from '@ts-foundation/core'
 *
 * const load = (id: number): Out<User> => repository
 *   .findOne(id)
 *   .then(Output.from)
 *   .catch(Output.fromError)
 *
 * const user = Output.resultOrThrowFailure(await load(1))
 *
 * const existing = (user: User | undefined): Output<User | undefined> => new Output({
 *   failure: user ? new ConflictFailure() : undefined,
 *   result: user,
 * })
 * ```
 */
export class Output<T> {

  readonly result: T | undefined
  readonly failure: Failure | undefined
  readonly cancel: Issue | undefined

  constructor (args: OutputArgs<T>) {
    const { cancel, failure, result } = args

    this.result = result
    this.failure = failure
    this.cancel = cancel
  }

  /**
   * @description An output holding `result`.
   */
  static from = <T>(result: T): Output<T> => new Output({ result })

  /**
   * @description An output holding the result `undefined`; it fits `Output<T | undefined>`, not `Output<T>`.
   */
  static empty = (): OutputEmpty => new Output({ result: undefined })

  /**
   * @description An output holding `failure`; it fits any `Output<T>`.
   */
  static failure = (failure: Failure): Output<never> => new Output<never>({ failure })

  /**
   * @description An output holding `cancel`, a new `OperationCanceledIssue` when left out; it fits any `Output<T>`.
   */
  static canceled = (cancel: Issue = new OperationCanceledIssue()): Output<never> => new Output<never>({ cancel })

  static getResult = <T>({ result }: Output<T>): T | undefined => result

  /**
   * @description The `wrap` of `Method.Return` for an `Output`: `of` checks its result, and what `of` gives goes into
   * a new output; an output carrying a failure or a cancel is returned as it is.
   */
  static wrap: OutputWrap = Object.freeze({
    get: Output.getResult,
    set: Output.from,
  })

  /**
   * @description Throws the cancel, as caught, or the failure; otherwise returns the output.
   */
  static orThrowFailure = <T>(output: Output<T>): Output<T> | never => {
    undefinedOrThrow(output)

    return output
  }

  /**
   * @description Throws the cancel, as caught, or the failure; otherwise returns the result, which an output without
   * either always holds.
   */
  static resultOrThrowFailure = <T>(output: Output<T>): T | never => {
    undefinedOrThrow(output)

    return output.result as T
  }

  /**
   * @description Throws the failure; otherwise returns nothing, for a cancel too: with no result to give, a chain
   * ended early as a cancel ends at the method returning the output.
   */
  static voidOrThrowFailure = <T>({ failure }: Output<T>): void | never => {
    if (failure) throw failure
  }

  /**
   * @description An output for anything caught: a canceled operation is kept as the output's cancel, a failure as
   * its failure, any other issue a `FailureInstance` under its code and status, any other value a `RuntimeFailure`,
   * each keeping it as `cause`; it fits any `Output<T>`, so `.catch(Output.fromError)` closes an `Out<T>` chain.
   * `Resolve.toIssue` differs: it keeps a cancel and any issue as they are.
   */
  static fromError = (e: unknown): Output<never> => {
    if (isCanceled(e)) return Output.canceled(e as Issue)

    if (isFailure(e)) return Output.failure(e)

    if (isIssue(e)) {
      return Output.failure(new FailureInstance({
        code: e.code,
        http_status: e.http_status,
        message: e.message,
        cause: e,
      }))
    }

    return Output.failure(new RuntimeFailure({
      message: messageOf(e),
      cause: e,
    }))
  }

}

export type Out<T> = Promise<Output<T>>

export type OutputEmpty = Output<undefined>

export type OutEmpty = Out<undefined>
