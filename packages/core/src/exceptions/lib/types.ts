import { Combine } from '../../types'

import { Issue } from './issue'

/**
 * @description The plain shape of an issue.
 */
export type TIssue = {

  /**
   * The issue's code, `scope.code` or `scope.code.sub`; the class's own when left out of the constructor.
   */
  code: IssueReasonCode

  /**
   * The HTTP status a handler answers with; the class's own when left out of the constructor.
   */
  http_status: number

  /**
   * The issue's message; the class's default when left out of the constructor.
   */
  message: string

  /**
   * The class's name.
   */
  name: string
}

/**
 * @description What an issue class gives `issueArgs` as its own: the code, status and message a constructor arg
 * left out falls back to.
 */
export type IssueDefaults = Pick<
  TIssue,
  | 'code'
  | 'http_status'
  | 'message'
>

/**
 * @description Constructor args of an issue; `cause` is the error it wraps, kept with its stack.
 */
export type IssueConstructorArgs = Combine<
  & Partial<
    Pick<
      TIssue,
      | 'code'
      | 'http_status'
      | 'message'
    >
  >
  & {

    /**
     * The error it wraps, kept with its stack.
     */
    cause?: unknown
  }
>

/**
 * @description The plain shape of a failure: an issue that also says where it happened and with which input, `T`
 * being the type of its `args`.
 */
export type TFailure<T extends object = object> = Combine<
  & TIssue
  & {

    /**
     * The input the failure happened with.
     */
    args: T | undefined

    /**
     * The name of the method it happened in.
     */
    method: string | undefined

    /**
     * What raised it: the class of the method, or the library's decorator.
     */
    sender: string | undefined
  }
>

/**
 * @description Constructor args of a failure; `cause` is the error it wraps, kept with its stack.
 */
export type FailureInstanceConstructorArgs<T extends object = object> = Combine<
  & Partial<Omit<TFailure<T>, 'name'>>
  & {

    /**
     * The error it wraps, kept with its stack.
     */
    cause?: unknown
  }
>

/**
 * @description One problem of a value that failed validation: `path` is where it is (`body.name`, `ids[2]`, empty for
 * the value itself), `code` its kind.
 */
export type ValidationIssue = {
  code: string
  message: string
  path: string
}

/**
 * @description The `args` of a `ValidationFailure`: every problem found.
 */
export type ValidationArgs = {

  /**
   * Every problem found, each with its path.
   */
  issues: ValidationIssue[]
}

/**
 * @description An entry of a batch that failed: its index in the batch the method was called with, and why.
 */
export type FailedEntry = {

  /**
   * The entry's index in the batch.
   */
  index: number

  /**
   * Why the entry failed.
   */
  issue: Issue
}

/**
 * @description The `args` of a `BulkFailure`: the entries of the batch that failed; the others were taken.
 */
export type BulkFailureArgs = {

  /**
   * The entries that failed, each by its index in the batch.
   */
  failed: FailedEntry[]
}

/**
 * @description `BulkFailure.of` args: the per-entry results of a batch, in the batch's order, and what tells a failed
 * one, beside the failure's own `message`, `method`, `sender` and `cause`.
 */
export type BulkFailureOfArgs<R> = Combine<
  & Partial<Pick<TFailure, 'message' | 'method' | 'sender'>>
  & {

    /**
     * The error it wraps, kept with its stack.
     */
    cause?: unknown

    /**
     * The issue of a failed result, `undefined` for one that was taken; takes the result and its index.
     */
    issueOf: (result: R, index: number) => Issue | undefined

    /**
     * The results the API gave, one per entry, in the batch's order.
     */
    results: readonly R[]
  }
>

/**
 * @description The format of an issue code: `scope.code` or `scope.code.sub`.
 */
export type IssueReasonCode =
  | `${ number }.${ number }`
  | `${ number }.${ number }.${ number }`

/**
 * @description An issue code split into its numeric parts.
 */
export type IssueReasonDecode = [scope: number, code: number, subCode?: number]

/**
 * @description What `Method.TryCatch` hands a transformer beside the error.
 */
export type IssueContext<P extends unknown[] = unknown[]> = {

  /**
   * The method's name, as the `RuntimeFailure` of an error no transformer recognises carries it.
   */
  method: string

  /**
   * The call's arguments as `Method.TryCatch` received them, before a decorator stacked below it maps them.
   */
  params: P

  /**
   * The class's name, as the `RuntimeFailure` of an error no transformer recognises carries it.
   */
  sender: string
}

/**
 * @description Turns an error it recognises into an issue of the library, and returns `undefined` for any other, as
 * `Method.TryCatch` tries its transformers in order. It also takes the call's context, so the issue it builds can
 * carry the input the failure happened with: `P` types the arguments, `unknown[]` for a transformer serving every
 * method, as the scope's do. A transformer taking the error alone is one too.
 *
 * @example
 *
 * ```ts
 * const storeIssueOf: IssueTransformer<[SendArgs]> = (e, { method, params: [{ bucket, key }], sender }) =>
 *   e instanceof NoSuchKey
 *     ? new NotFoundFailure({ args: { bucket, key }, cause: e, method, sender })
 *     : undefined
 * ```
 */
export type IssueTransformer<P extends unknown[] = unknown[]> = (e: unknown, context: IssueContext<P>) => Issue | undefined
