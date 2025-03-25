import { snakecase as bp } from '@ts-foundation/blueprints'

import { Combine } from '../../types'

namespace NS {

  export interface MethodDecorator<T> {
    (
      target: object,
      propertyKey: string,
      descriptor: PropertyDescriptor,
    ): TypedPropertyDescriptor<(...args: any[]) => T>
  }

  export type SingleArgs = Combine<
    & bp.Error<boolean>
  >

  export type RetryArgs = Combine<
    & bp.Count<number>
    & bp.DelayMs<number>
  >

  export type ThrottleArgs = Combine<
    & bp.Limit<number>
    & Partial<bp.TimeoutMs<number>>
  >

}

export default NS
