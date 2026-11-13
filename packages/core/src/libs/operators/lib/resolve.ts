import {
  IssueInstance,
  OperationCanceledIssue,
  RejectIssue,
} from '../../exceptions'

export abstract class Resolve {

  static asVoid = (): void => {}

  static asUndefined = (): undefined => undefined

  static fromError = (e: Error): IssueInstance => {
    if (e instanceof IssueInstance) return e

    return new RejectIssue({
      message: typeof e === 'object' ? e.message : e,
    })
  }

  static throwError = (e: Error): never => {
    throw Resolve.fromError(e)
  }

  static canceledOrThrowError (e: Error): void | never {
    if (e instanceof OperationCanceledIssue) return
    return Resolve.throwError(e)
  }

}
