import { Combine } from '../../types'

import { Issue } from './issue'

/**
 * @description The plain shape of an issue.
 */
export type TIssue = {

  /**
   * The issue's code, `scope.code` or `scope.code.sub`; the class's own when left out of the constructor.
   */
  code: string

  /**
   * The HTTP status a handler answers with; the class's own when left out of the constructor.
   */
  http_status: number | undefined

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
export type IssueInstanceConstructorArgs = Combine<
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
 * @description Turns an error it recognises into an issue of the library, and returns `undefined` for any other, as
 * `Method.TryCatch` tries its transformers in order.
 */
export type IssueTransformer = (e: unknown) => Issue | undefined
