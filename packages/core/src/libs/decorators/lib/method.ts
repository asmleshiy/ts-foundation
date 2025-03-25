import {
  OperationAbortedIssue,
  OperationThrottledIssue,
} from '../../exceptions'
import { Checkbox } from '../../types'
import { sleep } from '../../utils'

import { default as NS } from './method.types'

export default {

  Single (args?: Checkbox<NS.SingleArgs>): NS.MethodDecorator<Promise<any>> {

    const { error } = args || {}

    return (
      target: object,
      propertyKey: string,
      descriptor: PropertyDescriptor,
    ): PropertyDescriptor => {

      const func = descriptor.value
      const process = { isRunning: false }

      descriptor.value = async function (...args: any[]) {

        if (process.isRunning) {
          if (error) throw new OperationAbortedIssue()
          return
        }

        try {
          process.isRunning = true
          return await func.apply(this, args)
        }
        finally { process.isRunning = false }
      }

      Object.defineProperty(descriptor.value, 'name', { value: propertyKey })

      return descriptor
    }
  },

  Retry (args?: Checkbox<NS.RetryArgs>): NS.MethodDecorator<Promise<any>> {

    const { count = 3, delay_ms = 1_000 } = args || {}

    return (
      target: object,
      propertyKey: string,
      descriptor: PropertyDescriptor,
    ): PropertyDescriptor => {

      const func = descriptor.value

      descriptor.value = async function (...args: any[]) {

        const delay = Math.abs(delay_ms)
        let counter = Math.abs(count)

        do {
          try {
            return await func.apply(this, args)
          }
          catch (e: unknown) {
            if (!counter) throw e

            await sleep(delay)
          }
        }
        while (--counter >= 0)
      }

      Object.defineProperty(descriptor.value, 'name', { value: propertyKey })

      return descriptor
    }
  },

  Throttle (args: NS.ThrottleArgs): NS.MethodDecorator<Promise<any>> {

    const { limit = 100, timeout_ms = 500 } = args || {}

    return (
      target: object,
      propertyKey: string,
      descriptor: PropertyDescriptor,
    ): PropertyDescriptor => {

      const func = descriptor.value

      let counter: number = 0

      descriptor.value = async function (...args: any[]) {

        if (counter >= limit) {

          if (timeout_ms) {
            await sleep(timeout_ms)
          }

          if (counter >= limit) throw new OperationThrottledIssue()
        }

        try {
          counter++
          return await func.apply(this, args)
        }
        finally { counter-- }
      }

      Object.defineProperty(descriptor.value, 'name', { value: propertyKey })

      return descriptor
    }
  },
}
