import { Combine } from '../../types'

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
 * @description The plain shape of a failure: an issue that also says where it happened and with which input.
 */
export type TFailure = Combine<
  & TIssue
  & {
    args: object | undefined
    method: string | undefined
    sender: string | undefined
  }
>

/**
 * @description Constructor args of a failure; `cause` is the error it wraps, kept with its stack.
 */
export type FailureInstanceConstructorArgs = Combine<
  & Partial<Omit<TFailure, 'name'>>
  & {
    cause?: unknown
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
