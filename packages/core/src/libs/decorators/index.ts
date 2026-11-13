import { Checkbox } from '../types'

import { default as method } from './lib/method'
import { default as NS } from './lib/method.types'

type MethodDecorators = {
  Retry: (args?: Checkbox<NS.RetryArgs>) => NS.MethodDecorator<Promise<any>>
  Single: (args?: Checkbox<NS.SingleArgs>) => NS.MethodDecorator<Promise<any>>
  Throttle: (args: NS.ThrottleArgs) => NS.MethodDecorator<Promise<any>>
}

export const Method: Readonly<MethodDecorators> = Object.freeze({
  Single: method.Single,
  Throttle: method.Throttle,
  Retry: method.Retry,
})
