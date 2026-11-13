import { snakecase as bp } from '@ts-foundation/blueprints'

import {
  BaseIssue,
  Failure,
  FailureInstance,
  OperationCanceledIssue,
} from '../../exceptions'
import { Combine } from '../../types'

const undefinedOrThrow = (e?: Failure): undefined | never => {

  if (e instanceof BaseIssue) { throw e }

  if (e) { throw new FailureInstance(e) }
}

type OutputType<T> = Combine<
  & bp.Result<T | undefined>
  & bp.Failure<Failure | undefined>
>

type OutputConstructorArgs<T> = Partial<OutputType<T>>

export class Output<T> implements OutputType<T> {

  readonly result: T | undefined
  readonly failure: Failure | undefined

  constructor (args?: OutputConstructorArgs<T>) {

    const { result, failure } = args ?? {}

    this.result = result
    this.failure = failure
  }

  static from = <T extends undefined> (result: T): Output<T> => new Output({ result })

  static empty = (): OutputEmpty => new Output()

  static failure = (failure: Failure): OutputEmpty => new Output({ failure })

  static getResult = <T> ({ result }: Output<T>): T | undefined | never => result

  static getFailure = <T> ({ failure }: Output<T>): Failure | undefined | never => failure

  static orThrowFailure = <T> (output: Output<T>): Output<T> | never => {

    const { failure } = output

    return undefinedOrThrow(failure) || output
  }

  static resultOrThrowFailure = <T> ({ result, failure }: Output<T>): T | undefined | never => {

    return undefinedOrThrow(failure) || result
  }

  static voidOrThrowFailure = <T> ({ failure }: Output<T>): void | never => {

    return undefinedOrThrow(failure)
  }

  static emptyOrThrowFailure = <T> ({ failure }: Output<T>): OutputEmpty | never => {

    return undefinedOrThrow(failure) || Output.empty()
  }

  static fromErrorAsync = async (e: Error): OutEmpty => {
    return Output.fromError(e)
  }

  static fromError = (e: Error): OutputEmpty => {
    if (e instanceof OperationCanceledIssue) return Output.empty()

    if (e instanceof BaseIssue) return Output.failure(e)

    return Output.failure(new FailureInstance({
      message: typeof e === 'object' ? e.message : String(e),
    }))
  }

}

export type Out<T> = Promise<Output<T>>

export type OutputEmpty = Output<undefined>

export type OutEmpty = Out<undefined>
