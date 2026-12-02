import {
  Failure,
  FailureInstance,
  isFailure,
  isIssue,
} from '../../exceptions'

import { isCanceled, messageOf } from './caught'

type OutputConstructorArgs<T> = {
  failure?: Failure | undefined
  result?: T | undefined
}

/**
 * @description `Output.wrap`: fits `ReturnWrap` of `Method.Return` by shape, so operators does not import decorators.
 */
export type OutputWrap = {
  readonly get: (output: Output<any>) => any
  readonly set: (value: any) => Output<any>
}

const undefinedOrThrow = (failure: Failure | undefined): undefined | never => {
  if (failure) throw failure

  return undefined
}

/**
 * @description A result or a failure, for code that returns a failure instead of throwing it.
 *
 * @example
 *
 * ```ts
 * import { Out, Output } from '@ts-foundation/core'
 *
 * const load = (id: number): Out<User> => repository
 *   .findOne(id)
 *   .then(Output.from)
 *   .catch(Output.fromErrorAsync)
 *
 * const user = Output.resultOrThrowFailure(await load(1))
 *
 * ```
 */
export class Output<T> {

  readonly result: T | undefined
  readonly failure: Failure | undefined

  constructor (args?: OutputConstructorArgs<T>) {
    const { failure, result } = args ?? {}

    this.result = result
    this.failure = failure
  }

  /**
   * @description An output holding `result`.
   */
  static from = <T>(result: T): Output<T> => new Output({ result })

  /**
   * @description An output with neither result nor failure.
   */
  static empty = (): OutputEmpty => new Output()

  /**
   * @description An output holding `failure`.
   */
  static failure = (failure: Failure): OutputEmpty => new Output({ failure })

  static getResult = <T>({ result }: Output<T>): T | undefined => result

  static getFailure = <T>({ failure }: Output<T>): Failure | undefined => failure

  /**
   * @description The `wrap` of `Method.Return` for an `Output`: `of` checks its result, and what `of` gives goes into
   * a new output; an output carrying a failure is returned as it is.
   */
  static wrap: OutputWrap = Object.freeze({
    get: Output.getResult,
    set: Output.from,
  })

  /**
   * @description Throws the failure; otherwise returns the output.
   */
  static orThrowFailure = <T>(output: Output<T>): Output<T> | never => {
    undefinedOrThrow(output.failure)

    return output
  }

  /**
   * @description Throws the failure; otherwise returns the result.
   */
  static resultOrThrowFailure = <T>({ failure, result }: Output<T>): T | undefined | never => {
    undefinedOrThrow(failure)

    return result
  }

  /**
   * @description Throws the failure; otherwise returns nothing.
   */
  static voidOrThrowFailure = <T>({ failure }: Output<T>): void | never => {
    undefinedOrThrow(failure)
  }

  /**
   * @description Throws the failure; otherwise returns an empty output.
   */
  static emptyOrThrowFailure = <T>({ failure }: Output<T>): OutputEmpty | never => {
    undefinedOrThrow(failure)

    return Output.empty()
  }

  /**
   * @description `Output.fromError` as a promise, for `.catch(Output.fromErrorAsync)`.
   */
  static fromErrorAsync = async (e: unknown): OutEmpty => Output.fromError(e)

  /**
   * @description An output for anything caught: a canceled operation gives an empty output, a failure is kept
   * as is, any other issue or value becomes a `FailureInstance` that keeps it as `cause`. `Resolve.toIssue` differs:
   * it keeps a cancel and any issue as they are.
   */
  static fromError = (e: unknown): OutputEmpty => {
    if (isCanceled(e)) return Output.empty()

    if (isFailure(e)) return Output.failure(e)

    if (isIssue(e)) {
      return Output.failure(new FailureInstance({
        code: e.code,
        http_status: e.http_status,
        message: e.message,
        cause: e,
      }))
    }

    return Output.failure(new FailureInstance({
      message: messageOf(e),
      cause: e,
    }))
  }

}

export type Out<T> = Promise<Output<T>>

export type OutputEmpty = Output<undefined>

export type OutEmpty = Out<undefined>
