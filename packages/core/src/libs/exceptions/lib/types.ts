import { Combine } from '../../types'

export type Issue = {
  code: string
  http_status: number | undefined
  message: string
  name: string
}

export type IssueInstanceConstructorArgs = Partial<
  Pick<
    Issue,
    | 'code'
    | 'http_status'
    | 'message'
  >
>

export type Failure = Combine<
  & Issue
  & {
    args: object | undefined
    method: string | undefined
    sender: string | undefined
  }
>

export type FailureInstanceConstructorArgs = Partial<
  Omit<Failure, 'name'>
>

export type IssueReasonCode =
  | `${ number }.${ number }`
  | `${ number }.${ number }.${ number }`

export type IssueReasonDecode = [scope: number, code: number, subCode?: number]
