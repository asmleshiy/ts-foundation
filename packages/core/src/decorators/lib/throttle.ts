import { OperationCanceledIssue, OperationThrottledIssue, TypeFailure } from '../../exceptions'
import { registerDisposer } from '../../lifecycle/lib/registry'
import { scopeOf, storeOf, TsFoundationScope } from '../../lifecycle/lib/scope'
import { RateTakeResult } from '../../stores'
import { Checkbox } from '../../types'

import { canceledBy } from './abort'
import { checkBy, groupOf } from './by'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  AsyncMethod,
  FnDecorator,
  GroupedDecorator,
  GroupedFnDecorator,
  SharedThrottleArgs,
  ThrottleArgs,
  ThrottleByArgs,
  TypedMethodDecorator,
} from './method.types'
import { unref } from './shared-interval'
import { checkSharedKey, toStoreFailure } from './shared-lock'
import { recordEvent } from './telemetry'

const DECORATOR = 'Method.Throttle'

type Timer = ReturnType<typeof setTimeout>

type ThrottleOptions = Checkbox<ThrottleArgs> | SharedThrottleArgs | ThrottleByArgs<unknown[]>

/**
 * @description `admit` records a start when the window has room and returns `0`, otherwise the milliseconds to wait
 * before asking again; `idle_in_ms` how long the window still holds a start, `0` once it holds none.
 */
type Gate = {
  admit: () => number | Promise<number>
  idle_in_ms: () => number
}

type WindowArgs = {
  limit: number
  per_ms: number
}

type RateArgs = {
  id: string | undefined
  limit: number
  method: string
  per_ms: number
  scope: TsFoundationScope
  shared: string
}

type Waiter = {
  cancel: (e: unknown) => void
  start: () => void
  timer?: Timer
}

/**
 * @description The state of one group: its window or store key, its queue, the store request in flight, the timer
 * before the head may ask again, and the timer that drops the group once its window empties.
 */
type Group = {
  asking: boolean
  gate: Gate
  id: string | undefined
  idle_timer?: Timer
  queue: Waiter[]
  unregister?: () => void
  wait_timer?: Timer
}

const windowGate = ({ limit, per_ms }: WindowArgs): Gate => {
  const starts: number[] = []

  const expire = (now: number): void => {
    while (starts.length && now - (starts[0] ?? now) >= per_ms) {
      starts.shift()
    }
  }

  return {
    admit: () => {
      const now = Date.now()

      expire(now)

      if (starts.length < limit) {
        starts.push(now)

        return 0
      }

      const [oldest] = starts

      return oldest === undefined ? per_ms : oldest + per_ms - now
    },
    idle_in_ms: () => {
      const last = starts.at(-1)

      return last === undefined ? 0 : Math.max(last + per_ms - Date.now(), 0)
    },
  }
}

const rateGate = ({ id, limit, method, per_ms, scope, shared }: RateArgs): Gate => ({
  admit: async () => {
    const rate = storeOf('rate', scope)

    if (!rate) {
      throw new TypeFailure({
        message: `${ DECORATOR }({ shared: '${ shared }' }) needs a rate store: set one on the scope '${ scope.name }'`,
      })
    }

    let result: RateTakeResult

    try {
      result = await rate.take({
        key: id === undefined
          ? { name: shared }
          : {
            id,
            name: shared,
          },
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
  },
  idle_in_ms: () => 0,
})

const isSharedRate = (args: object | undefined): args is SharedThrottleArgs => {
  if (!args || !('shared' in args)) return false

  checkSharedKey(DECORATOR, (args as Partial<SharedThrottleArgs>).shared)

  return true
}

const buildThrottle = (args?: ThrottleOptions): Wrap => {
  const shared = isSharedRate(args) ? args : undefined
  const {
    by,
    limit = 100,
    per_ms = 1_000,
    timeout_ms = 500,
  } = (args || {}) as Partial<ThrottleByArgs<unknown[]>>
  const foundationScope = scopeOf(DECORATOR, args?.scope)

  checkBy(DECORATOR, by)

  return (method, scope) => {
    const newGroup = (id: string | undefined): Group => ({
      asking: false,
      gate: shared
        ? rateGate({
          id,
          limit,
          method: scope.name,
          per_ms,
          scope: foundationScope,
          shared: shared.shared,
        })
        : windowGate({
          limit,
          per_ms,
        }),
      id,
      queue: [],
    })
    const single = by ? undefined : newGroup(undefined)
    const groups = new Map<string, Group>()

    const groupFor = (id: string | undefined): Group => {
      if (single) return single

      const key = id as string
      const found = groups.get(key)

      if (found) return found

      const group = newGroup(key)

      groups.set(key, group)

      return group
    }

    /**
     * @description Drops a group of `by` once it holds nothing: no queue, no store request, an empty window.
     */
    const forget = (group: Group): void => {
      if (group === single || group.queue.length || group.asking || group.idle_timer) return

      const idle_in_ms = group.gate.idle_in_ms()

      if (idle_in_ms <= 0) {
        if (groups.get(group.id as string) === group) groups.delete(group.id as string)

        return
      }

      group.idle_timer = setTimeout(() => {
        group.idle_timer = undefined
        forget(group)
      }, idle_in_ms)
      unref(group.idle_timer)
    }

    const stopWaitTimer = (group: Group): void => {
      clearTimeout(group.wait_timer)
      group.wait_timer = undefined
    }

    const cancelQueue = (group: Group): void => {
      group.unregister = undefined
      stopWaitTimer(group)

      group.queue.splice(0).forEach(waiter => {
        clearTimeout(waiter.timer)
        waiter.cancel(new OperationCanceledIssue())
      })

      forget(group)
    }

    const track = (group: Group): void => {
      if (group.queue.length) {
        group.unregister ??= registerDisposer(scope.unit(), () => cancelQueue(group), foundationScope)

        return
      }

      group.unregister?.()
      group.unregister = undefined
      stopWaitTimer(group)
      forget(group)
    }

    const leave = (group: Group, waiter: Waiter): boolean => {
      const index = group.queue.indexOf(waiter)

      if (index < 0) return false

      group.queue.splice(index, 1)
      clearTimeout(waiter.timer)

      return true
    }

    /**
     * Applies an admission to the head of the queue: starts it, rejects it under `timeout_ms: 0`, or waits.
     * `false` when the queue has to wait.
     */
    const settle = (group: Group, wait_ms: number): boolean => {
      const [head] = group.queue

      if (!head) return false

      if (wait_ms <= 0) {
        leave(group, head)
        head.start()

        return true
      }

      if (timeout_ms <= 0) {
        leave(group, head)
        head.cancel(new OperationThrottledIssue())

        return true
      }

      group.wait_timer = setTimeout(() => {
        group.wait_timer = undefined
        drain(group)
      }, wait_ms)

      return false
    }

    const ask = (group: Group, asked: Waiter, verdict: Promise<number>): void => {
      group.asking = true

      verdict.then(
        wait_ms => {
          group.asking = false
          settle(group, wait_ms)
          drain(group)
        },
        (error: unknown) => {
          group.asking = false

          if (leave(group, asked)) asked.cancel(error)

          drain(group)
        },
      )
    }

    function drain (group: Group): void {
      while (group.queue.length && !group.asking && group.wait_timer === undefined) {
        const verdict = group.gate.admit()

        if (typeof verdict !== 'number') {
          ask(group, group.queue[0] as Waiter, verdict)
          break
        }

        if (!settle(group, verdict)) break
      }

      track(group)
    }

    /**
     * @description A call that never waits, in shared mode: it asks the store itself instead of queueing behind a call
     * whose answer is pending, so concurrent calls under the limit all start; over it, `OperationThrottledIssue`.
     */
    const admitAtOnce = async (group: Group): Promise<void | never> => {
      try {
        if (await group.gate.admit() > 0) throw new OperationThrottledIssue()
      }
      finally {
        forget(group)
      }
    }

    const acquire = (group: Group, signal: AbortSignal | undefined): Promise<void> => new Promise((resolve, reject) => {
      if (timeout_ms <= 0 && group.queue.length) {
        reject(new OperationThrottledIssue())

        return
      }

      const abort = (): void => {
        if (!signal || !leave(group, waiter)) return

        track(group)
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
          leave(group, waiter)
          track(group)
          reject(new OperationThrottledIssue())
        }, timeout_ms)
      }

      signal?.addEventListener('abort', abort, { once: true })
      group.queue.push(waiter)
      drain(group)
    })

    return async call => {
      const { signal } = call.context

      if (signal?.aborted) throw canceledBy(signal)

      const group = groupFor(groupOf(DECORATOR, by, call.params))
      const asked = Date.now()

      if (!shared && !group.queue.length && group.wait_timer === undefined && group.gate.admit() === 0) {
        forget(group)
      }
      else if (shared && timeout_ms <= 0) {
        await admitAtOnce(group)
      }
      else {
        await acquire(group, signal)
      }

      recordEvent(foundationScope, {
        decorator: DECORATOR,
        function: scope.functionOf(call.self),
        name: 'throttled',
        scope: foundationScope.name,
        wait_ms: Date.now() - asked,
      })

      return method(call)
    }
  }
}

/**
 * @description Starts at most `limit` calls of the method in any `per_ms` window (1 second by default), shared by
 * every instance. A call over the limit waits in a queue, first in first out, and throws `OperationThrottledIssue`
 * if it does not start within `timeout_ms`; `timeout_ms: 0` throws at once when the window is full.
 * `TsFoundation.dispose()` cancels the queued calls with `OperationCanceledIssue`. `Throttle` limits starts only: to
 * cap the calls running at once, stack `Method.Concurrency` below it.
 *
 * `by` puts each call in a group of its own, a window and a queue per value: it takes the method's arguments as the
 * caller passed them and returns a string, else the call throws `TypeFailure`; a `by` that throws rejects the call
 * with its error. A group leaves memory once its queue and window are empty.
 *
 * With `shared`, starts are counted in the `RateStore` key `{ name: shared }`, `{ name: shared, id: <group> }`
 * with `by`, so `limit` per `per_ms` holds across every instance in every process; each user of a key must pass
 * the same `limit` and `per_ms`. The queues stay per process: only the call at the head of a queue asks the store,
 * and a denied call waits the `retry_in_ms` the store returns; with `timeout_ms: 0` no call waits, so each asks the
 * store itself and concurrent calls under the limit all start. A failing store rejects that call with
 * `StoreFailure` and the method does not run; no store set with `TsFoundation.setStore` rejects with
 * `TypeFailure`.
 *
 * @example
 *
 * ```ts
 * class Api {
 *
 *   @Method.Throttle({
 *     limit: 10,
 *     per_ms: 1_000,
 *     timeout_ms: 5_000,
 *   })
 *   async send (event: Event): Promise<void> { … }
 *
 *   @Method.Throttle({
 *     by: (request: Request) => request.ip,
 *     limit: 50,
 *     shared: 'api.reports',
 *     timeout_ms: 0,
 *   })
 *   async pull (request: Request): Promise<Report> { … }
 *
 * }
 * ```
 */
export function Throttle (args?: Checkbox<ThrottleArgs>): TypedMethodDecorator<AsyncMethod>
export function Throttle<P extends unknown[]> (args: ThrottleByArgs<P>): GroupedDecorator<P>
export function Throttle<P extends unknown[] = unknown[]> (args: SharedThrottleArgs<P>): GroupedDecorator<P>
export function Throttle (args?: ThrottleOptions): GroupedDecorator<unknown[]> {
  return decorate(buildThrottle(args))
}

/**
 * @description The function form of `Method.Throttle`: `Fn.Throttle(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function ThrottleFn (args?: Checkbox<ThrottleArgs>): FnDecorator<AsyncMethod>
export function ThrottleFn<P extends unknown[]> (args: ThrottleByArgs<P>): GroupedFnDecorator<P>
export function ThrottleFn<P extends unknown[] = unknown[]> (args: SharedThrottleArgs<P>): GroupedFnDecorator<P>
export function ThrottleFn (args?: ThrottleOptions): GroupedFnDecorator<unknown[]> {
  return decorateFn(buildThrottle(args))
}
