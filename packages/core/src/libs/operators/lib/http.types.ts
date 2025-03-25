import { snakecase as bp } from '@ts-foundation/blueprints'

import { Combine } from '../../types'

export type SimpleResponse<T = unknown> = Combine<
  & bp.Status<number>
  & bp.Data<T>
>

export type HttpError = Combine<
  & bp.Name<string>
  & bp.Message<string>
  & bp.Response<SimpleResponse<any>>
>
