
import { snakecase as bp } from '@ts-foundation/blueprints'

import { Combine, Select, Subtract } from '../../types'

export type Issue = Combine<
  & bp.Name<string>
  & bp.Message<string>
  & bp.Code<string>
  & bp.HttpStatus<number | undefined>
>

export type IssueInstanceConstructorArgs = Partial<
  Select<
    & bp.Message
    & bp.Code
    & bp.HttpStatus
    , Issue
  >
>

export type Failure = Combine<
  & Issue
  & bp.Sender<string | undefined>
  & bp.Method<string | undefined>
  & bp.HttpStatus<number | undefined>
  & bp.Args<object | undefined>
>

export type FailureInstanceConstructorArgs = Partial<
  Subtract<
    & bp.Name
    , Failure
  >
>

export type IssueReasonCode =
  | `${ number }.${ number }`
  | `${ number }.${ number }.${ number }`

export type IssueReasonDecode = [scope: number, code: number, subCode?: number]
