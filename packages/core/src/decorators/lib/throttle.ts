import { OperationCanceledIssue, OperationThrottledIssue } from '../../exceptions'
import { registerDisposer } from '../../lifecycle/lib/registry'
import { Checkbox } from '../../types'

import { decorate } from './decorate'
import { AsyncMethod, ThrottleArgs, TypedMethodDecorator } from './method.types'

type Waiter = {
  cancel: (e: unknown) => void
  start: () => void
  timer: ReturnType<typeof setTimeout>
}

/**
 * @description Starts at most `limit` calls of the method in any `per_ms` window (1 second by default), and,
 * with `concurrency`, keeps at most that many running at once. The limits are shared by every instance. A
 * call over a limit waits in a queue, first in first out, and throws `OperationThrottledIssue` if it does not
 * start within `timeout_ms`; `timeout_ms: 0` throws at once. `TsFoundation.dispose()` cancels the queued calls
 * with `OperationCanceledIssue`; running calls finish.
 *
 * @example
 *
 * ```ts
 * class Api {
 *
 *   @Method.Throttle({
 *     concurrency: 3,
 *     limit: 10,
 *     per_ms: 1_000,
 *     timeout_ms: 5_000,
 *   })
 *   async send (event: Event): Promise<void> { … }
 *
 * }
 * ```
 */
export function Throttle (args?: Checkbox<ThrottleArgs>): TypedMethodDecorator<AsyncMethod> {
  const {
    concurrency = Infinity,
    limit = 100,
    per_ms = 1_000,
    timeout_ms = 500,
  } = args || {}

  return decorate(method => {
    const starts: number[] = []
    const queue: Waiter[] = []
    const owner = {}

    let running = 0
    let windowTimer: ReturnType<typeof setTimeout> | undefined
    let unregister: (() => void) | undefined

    const stopWindowTimer = (): void => {
      clearTimeout(windowTimer)
      windowTimer = undefined
    }

    const cancelQueue = (): void => {
      unregister = undefined
      stopWindowTimer()

      queue.splice(0).forEach(waiter => {
        clearTimeout(waiter.timer)
        waiter.cancel(new OperationCanceledIssue())
      })
    }

    const track = (): void => {
      if (queue.length) {
        unregister ??= registerDisposer(owner, cancelQueue)

        return
      }

      unregister?.()
      unregister = undefined
      stopWindowTimer()
    }

    const hasSlot = (now: number): boolean => {
      while (starts.length && now - (starts[0] ?? now) >= per_ms) {
        starts.shift()
      }

      return running < concurrency && starts.length < limit
    }

    const take = (now: number): void => {
      starts.push(now)
      running++
    }

    const drain = (): void => {
      const now = Date.now()

      while (queue.length && hasSlot(now)) {
        const waiter = queue.shift() as Waiter

        clearTimeout(waiter.timer)
        take(now)
        waiter.start()
      }

      track()

      const [oldest] = starts

      if (!queue.length || windowTimer !== undefined || oldest === undefined || starts.length < limit) return

      windowTimer = setTimeout(() => {
        windowTimer = undefined
        drain()
      }, oldest + per_ms - now)
    }

    const acquire = (): Promise<void> => {
      const now = Date.now()

      if (!queue.length && hasSlot(now)) {
        take(now)

        return Promise.resolve()
      }

      if (timeout_ms <= 0) return Promise.reject(new OperationThrottledIssue())

      return new Promise((resolve, reject) => {
        const waiter: Waiter = {
          cancel: reject,
          start: resolve,
          timer: setTimeout(() => {
            queue.splice(queue.indexOf(waiter), 1)
            track()
            reject(new OperationThrottledIssue())
          }, timeout_ms),
        }

        queue.push(waiter)
        drain()
      })
    }

    return async function (this: unknown, ...params: unknown[]): Promise<unknown> {
      await acquire()

      try {
        return await method.apply(this, params)
      }
      finally {
        running--
        drain()
      }
    }
  })
}
