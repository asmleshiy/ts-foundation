import { OperationCanceledIssue, OperationThrottledIssue, TypeFailure } from '../../exceptions'
import { registerDisposer } from '../../lifecycle/lib/registry'
import { scopeOf, storeOf, TsFoundationScope } from '../../lifecycle/lib/scope'
import { RateTakeResult } from '../../stores'
import { Checkbox } from '../../types'

import { canceledBy } from './abort'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  AsyncMethod,
  FnDecorator,
  SharedThrottleArgs,
  ThrottleArgs,
  TypedMethodDecorator,
} from './method.types'
import { checkSharedKey, toStoreFailure } from './shared-lock'
import { recordEvent } from './telemetry'

const DECORATOR = 'Method.Throttle'

/**
 * Records a start when the window has room and returns `0`; otherwise returns the milliseconds to wait before
 * asking again.
 */
type Admission = () => number | Promise<number>

type WindowArgs = {
  limit: number
  per_ms: number
}

type RateArgs = {
  limit: number
  method: string
  per_ms: number
  scope: TsFoundationScope
  shared: string
}

type Waiter = {
  cancel: (e: unknown) => void
  start: () => void
  timer?: ReturnType<typeof setTimeout>
}

const windowAdmission = ({ limit, per_ms }: WindowArgs): Admission => {
  const starts: number[] = []

  return () => {
    const now = Date.now()

    while (starts.length && now - (starts[0] ?? now) >= per_ms) {
      starts.shift()
    }

    if (starts.length < limit) {
      starts.push(now)

      return 0
    }

    const [oldest] = starts

    return oldest === undefined ? per_ms : oldest + per_ms - now
  }
}

const rateAdmission = ({ limit, method, per_ms, scope, shared }: RateArgs): Admission => async () => {
  const rate = storeOf('rate', scope)

  if (!rate) {
    throw new TypeFailure({
      message: `${ DECORATOR }({ shared: '${ shared }' }) needs a rate store: set one on the scope '${ scope.name }'`,
    })
  }

  let result: RateTakeResult

  try {
    result = await rate.take({
      key: { name: shared },
      limit,
      per_ms,
    })
  }
  catch (cause) {
    throw toStoreFailure({
      cause,
      decorator: DECORATOR,
      method,
      shared,
    })
  }

  return result.allowed ? 0 : Math.max(result.retry_in_ms, 1)
}

const isSharedRate = (args: object | undefined): args is SharedThrottleArgs => {
  if (!args || !('shared' in args)) return false

  checkSharedKey(DECORATOR, (args as Partial<SharedThrottleArgs>).shared)

  return true
}

const buildThrottle = (args?: Checkbox<ThrottleArgs> | SharedThrottleArgs): Wrap => {
  const shared = isSharedRate(args) ? args : undefined
  const {
    concurrency = Infinity,
    limit = 100,
    per_ms = 1_000,
    timeout_ms = 500,
  } = args || {}
  const foundationScope = scopeOf(DECORATOR, args?.scope)

  return (method, scope) => {
    const admit = shared
      ? rateAdmission({
        limit,
        method: scope.name,
        per_ms,
        scope: foundationScope,
        shared: shared.shared,
      })
      : windowAdmission({
        limit,
        per_ms,
      })
    const queue: Waiter[] = []

    let running = 0
    let asking = false
    let waitTimer: ReturnType<typeof setTimeout> | undefined
    let unregister: (() => void) | undefined

    const stopWaitTimer = (): void => {
      clearTimeout(waitTimer)
      waitTimer = undefined
    }

    const cancelQueue = (): void => {
      unregister = undefined
      stopWaitTimer()

      queue.splice(0).forEach(waiter => {
        clearTimeout(waiter.timer)
        waiter.cancel(new OperationCanceledIssue())
      })
    }

    const track = (): void => {
      if (queue.length) {
        unregister ??= registerDisposer(scope.unit(), cancelQueue, foundationScope)

        return
      }

      unregister?.()
      unregister = undefined
      stopWaitTimer()
    }

    const leave = (waiter: Waiter): boolean => {
      const index = queue.indexOf(waiter)

      if (index < 0) return false

      queue.splice(index, 1)
      clearTimeout(waiter.timer)

      return true
    }

    /**
     * Applies an admission to the head of the queue: starts it, rejects it under `timeout_ms: 0`, or waits.
     * `false` when the queue has to wait.
     */
    const settle = (wait_ms: number): boolean => {
      const [head] = queue

      if (!head) return false

      if (wait_ms <= 0) {
        leave(head)
        running++
        head.start()

        return true
      }

      if (timeout_ms <= 0) {
        leave(head)
        head.cancel(new OperationThrottledIssue())

        return true
      }

      waitTimer = setTimeout(() => {
        waitTimer = undefined
        drain()
      }, wait_ms)

      return false
    }

    const ask = (asked: Waiter, verdict: Promise<number>): void => {
      asking = true

      verdict.then(
        wait_ms => {
          asking = false
          settle(wait_ms)
          drain()
        },
        (error: unknown) => {
          asking = false

          if (leave(asked)) asked.cancel(error)

          drain()
        },
      )
    }

    function drain (): void {
      while (queue.length && !asking && waitTimer === undefined && running < concurrency) {
        const verdict = admit()

        if (typeof verdict !== 'number') {
          ask(queue[0] as Waiter, verdict)
          break
        }

        if (!settle(verdict)) break
      }

      track()
    }

    const acquire = (signal: AbortSignal | undefined): Promise<void> => new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(canceledBy(signal))

        return
      }

      if (timeout_ms <= 0 && (queue.length || running >= concurrency)) {
        reject(new OperationThrottledIssue())

        return
      }

      const abort = (): void => {
        if (!signal || !leave(waiter)) return

        track()
        reject(canceledBy(signal))
      }
      const stop = (): void => signal?.removeEventListener('abort', abort)
      const waiter: Waiter = {
        cancel: e => {
          stop()
          reject(e)
        },
        start: () => {
          stop()
          resolve()
        },
      }

      if (timeout_ms > 0) {
        waiter.timer = setTimeout(() => {
          stop()
          leave(waiter)
          track()
          reject(new OperationThrottledIssue())
        }, timeout_ms)
      }

      signal?.addEventListener('abort', abort, { once: true })
      queue.push(waiter)
      drain()
    })

    return async call => {
      const asked = Date.now()

      await acquire(call.context.signal)

      recordEvent(foundationScope, {
        decorator: DECORATOR,
        function: scope.functionOf(call.self),
        name: 'throttled',
        scope: foundationScope.name,
        wait_ms: Date.now() - asked,
      })

      try {
        return await method(call)
      }
      finally {
        running--
        drain()
      }
    }
  }
}

/**
 * @description Starts at most `limit` calls of the method in any `per_ms` window (1 second by default), and,
 * with `concurrency`, keeps at most that many running at once. The limits are shared by every instance. A
 * call over a limit waits in a queue, first in first out, and throws `OperationThrottledIssue` if it does not
 * start within `timeout_ms`; `timeout_ms: 0` throws at once. `TsFoundation.dispose()` cancels the queued calls
 * with `OperationCanceledIssue`; running calls finish.
 *
 * With `shared`, starts are counted in the `RateStore` key `{ name: shared }`, so `limit` per `per_ms` holds
 * across every instance in every process; each process must pass the same `limit` and `per_ms` for one key.
 * The queue and `concurrency` stay per process: only the call at the head of the queue asks the store, and a
 * denied call waits the `retry_in_ms` the store returns. A failing store rejects that call with
 * `StoreFailure` and the method does not run; no store set with `TsFoundation.setStore` rejects with
 * `TypeFailure`.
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
 *   @Method.Throttle({
 *     limit: 50,
 *     shared: 'api.reports',
 *   })
 *   async pull (id: string): Promise<Report> { … }
 *
 * }
 * ```
 */
export function Throttle (args?: Checkbox<ThrottleArgs>): TypedMethodDecorator<AsyncMethod>
export function Throttle (args: SharedThrottleArgs): TypedMethodDecorator<AsyncMethod>
export function Throttle (args?: Checkbox<ThrottleArgs> | SharedThrottleArgs): TypedMethodDecorator<AsyncMethod> {
  return decorate(buildThrottle(args))
}

/**
 * @description The function form of `Method.Throttle`: `Fn.Throttle(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function ThrottleFn (args?: Checkbox<ThrottleArgs>): FnDecorator<AsyncMethod>
export function ThrottleFn (args: SharedThrottleArgs): FnDecorator<AsyncMethod>
export function ThrottleFn (args?: Checkbox<ThrottleArgs> | SharedThrottleArgs): FnDecorator<AsyncMethod> {
  return decorateFn(buildThrottle(args))
}
