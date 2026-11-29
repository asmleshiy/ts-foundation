import { Combine } from '../../types'

import { Issue } from './issue'

/**
 * @description The plain shape of an issue.
 */
export type TIssue = {
  code: string
  http_status: number | undefined
  message: string
  name: string
}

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
    args: T | undefined
    method: string | undefined
    sender: string | undefined
  }
>

/**
 * @description Constructor args of a failure; `cause` is the error it wraps, kept with its stack.
 */
export type FailureInstanceConstructorArgs<T extends object = object> = Combine<
  & Partial<Omit<TFailure<T>, 'name'>>
  & {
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
