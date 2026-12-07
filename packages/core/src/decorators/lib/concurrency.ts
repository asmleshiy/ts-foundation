import { OperationCanceledIssue, OperationThrottledIssue, TypeFailure } from '../../exceptions'
import { registerDisposer } from '../../lifecycle/lib/registry'
import { scopeOf } from '../../lifecycle/lib/scope'

import { canceledBy } from './abort'
import { checkBy, groupOf } from './by'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  ConcurrencyArgs,
  GroupedDecorator,
  GroupedFnDecorator,
} from './method.types'
import { recordEvent } from './telemetry'

const DECORATOR = 'Method.Concurrency'

type Waiter = {
  cancel: (e: unknown) => void
  start: () => void
  timer?: ReturnType<typeof setTimeout>
}

/**
 * @description The slots of one group: the calls running and the calls waiting for a slot.
 */
type Pool = {
  id: string | undefined
  queue: Waiter[]
  running: number
  unregister?: () => void
}

const checkArgs: (args: ConcurrencyArgs | undefined) => asserts args is ConcurrencyArgs = args => {
  const { limit, timeout_ms } = args || {}

  if (!(typeof limit === 'number' && limit > 0)) {
    throw new TypeFailure({ message: `${ DECORATOR } takes a positive limit` })
  }

  if (timeout_ms !== undefined && !(typeof timeout_ms === 'number' && timeout_ms >= 0)) {
    throw new TypeFailure({ message: `${ DECORATOR } takes a timeout_ms of 0 or more` })
  }
}

const buildConcurrency = (args: ConcurrencyArgs | undefined): Wrap => {
  checkArgs(args)

  const {
    by,
    limit,
    timeout_ms,
  } = args

  checkBy(DECORATOR, by)

  const foundationScope = scopeOf(DECORATOR, args.scope)

  return (method, scope) => {
    const newPool = (id: string | undefined): Pool => ({
      id,
      queue: [],
      running: 0,
    })
    const single = by ? undefined : newPool(undefined)
    const pools = new Map<string, Pool>()

    const poolFor = (id: string | undefined): Pool => {
      if (single) return single

      const key = id as string
      const found = pools.get(key)

      if (found) return found

      const pool = newPool(key)

      pools.set(key, pool)

      return pool
    }

    /**
     * @description Drops a pool of `by` once no call runs or waits in it.
     */
    const forget = (pool: Pool): void => {
      if (pool === single || pool.running || pool.queue.length) return

      if (pools.get(pool.id as string) === pool) pools.delete(pool.id as string)
    }

    const cancelQueue = (pool: Pool): void => {
      pool.unregister = undefined

      pool.queue.splice(0).forEach(waiter => {
        clearTimeout(waiter.timer)
        waiter.cancel(new OperationCanceledIssue())
      })

      forget(pool)
    }

    const track = (pool: Pool): void => {
      if (pool.queue.length) {
        pool.unregister ??= registerDisposer(scope.unit(), () => cancelQueue(pool), foundationScope)

        return
      }

      pool.unregister?.()
      pool.unregister = undefined
      forget(pool)
    }

    const leave = (pool: Pool, waiter: Waiter): boolean => {
      const index = pool.queue.indexOf(waiter)

      if (index < 0) return false

      pool.queue.splice(index, 1)
      clearTimeout(waiter.timer)

      return true
    }

    const release = (pool: Pool): void => {
      pool.running--

      const next = pool.queue.shift()

      if (next) {
        clearTimeout(next.timer)
        pool.running++
        next.start()
      }

      track(pool)
    }

    const wait = (pool: Pool, signal: AbortSignal | undefined): Promise<void> => new Promise((resolve, reject) => {
      if (timeout_ms !== undefined && timeout_ms <= 0) {
        reject(new OperationThrottledIssue())

        return
      }

      const abort = (): void => {
        if (!signal || !leave(pool, waiter)) return

        track(pool)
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

      if (timeout_ms !== undefined) {
        waiter.timer = setTimeout(() => {
          stop()
          leave(pool, waiter)
          track(pool)
          reject(new OperationThrottledIssue())
        }, timeout_ms)
      }

      signal?.addEventListener('abort', abort, { once: true })
      pool.queue.push(waiter)
      track(pool)
    })

    return async call => {
      const { signal } = call.context

      if (signal?.aborted) throw canceledBy(signal)

      const pool = poolFor(groupOf(DECORATOR, by, call.params))
      const asked = Date.now()

      if (pool.running < limit && !pool.queue.length) {
        pool.running++
      }
      else {
        try {
          await wait(pool, signal)
        }
        finally {
          forget(pool)
        }
      }

      recordEvent(foundationScope, {
        decorator: DECORATOR,
        function: scope.functionOf(call.self),
        name: 'admitted',
        scope: foundationScope.name,
        wait_ms: Date.now() - asked,
      })

      try {
        return await method(call)
      }
      finally {
        release(pool)
      }
    }
  }
}

/**
 * @description Keeps at most `limit` calls of the method running at once, shared by every instance. A call over
 * the limit waits for a slot in a queue, first in first out, without a time limit unless `timeout_ms` is set, then
 * throws `OperationThrottledIssue`; `timeout_ms: 0` throws at once when no slot is free. `TsFoundation.dispose()`
 * cancels the queued calls with `OperationCanceledIssue`; running calls finish. The slots are per process: there is
 * no shared mode.
 *
 * `by` puts each call in a group of its own, `limit` slots per value: it takes the method's arguments as the caller
 * passed them and returns a string, else the call throws `TypeFailure`; a `by` that throws rejects the call with
 * its error. A group leaves memory once no call runs or waits in it.
 *
 * `Concurrency` makes a call wait for its turn; to skip a call made while another runs, or to hold one run at a
 * time across processes, use `Method.Single`.
 *
 * Stacked with `Method.Throttle`, `Throttle` goes above: a call waiting for its rate does not hold a slot.
 *
 * @example
 *
 * ```ts
 * class Imports {
 *
 *   @Method.Throttle({ limit: 10 })
 *   @Method.Concurrency({
 *     by: (account: string) => account,
 *     limit: 1,
 *   })
 *   async run (account: string): Promise<void> { … }
 *
 * }
 * ```
 */
export function Concurrency<P extends unknown[] = unknown[]> (args: ConcurrencyArgs<P>): GroupedDecorator<P> {
  return decorate(buildConcurrency(args as ConcurrencyArgs))
}

/**
 * @description The function form of `Method.Concurrency`: `Fn.Concurrency(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function ConcurrencyFn<P extends unknown[] = unknown[]> (args: ConcurrencyArgs<P>): GroupedFnDecorator<P> {
  return decorateFn(buildConcurrency(args as ConcurrencyArgs))
}
