import { registerDisposer } from '../../lifecycle/lib/registry'
import { scopeOf } from '../../lifecycle/lib/scope'
import { Checkbox } from '../../types'

import { checkSignal } from './abort'
import { checkBy, groupOf } from './by'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  BulkArgs,
  BulkDecorator,
  BulkFnDecorator,
  SharedBulkArgs,
} from './method.types'
import {
  isSharedBulk,
  sendEntries,
  sharedBulk,
} from './shared-bulk'

type Batch = {
  done: Promise<void>
  entries: unknown[]
  reject: (e: unknown) => void
  resolve: () => void
  timer: ReturnType<typeof setTimeout>
  unregister: () => void
}

const DECORATOR = 'Method.Bulk'

const ALL_ENTRIES: unique symbol = Symbol('all-entries')

const buildBulk = <T = never> (args?: Checkbox<BulkArgs<T>> | SharedBulkArgs<T>): Wrap => {
  checkBy(DECORATOR, args?.by)

  if (isSharedBulk<T>(args)) {
    const shared = args

    return (method, scope) => sharedBulk(shared, method, scope)
  }

  const {
    amount = 100,
    by,
    per_ms = 1_000,
  } = args || {}
  const foundationScope = scopeOf(DECORATOR, args?.scope)

  const size = Math.max(1, amount)

  return (method, scope) => {
    const groups = new WeakMap<object, Map<PropertyKey, Batch>>()

    const batchesOf = (owner: object): Map<PropertyKey, Batch> => {
      const known = groups.get(owner)

      if (known) return known

      const created = new Map<PropertyKey, Batch>()

      groups.set(owner, created)

      return created
    }

    const send = (self: unknown, batches: Map<PropertyKey, Batch>, key: PropertyKey): void => {
      const batch = batches.get(key)

      if (!batch) return

      batches.delete(key)
      clearTimeout(batch.timer)
      batch.unregister()

      sendEntries({
        entries: batch.entries,
        foundation_scope: foundationScope,
        method,
        scope,
        self,
      })
        .then(() => batch.resolve(), batch.reject)
    }

    const open = (self: unknown, owner: object, batches: Map<PropertyKey, Batch>, key: PropertyKey): Batch => {
      const settle: Pick<Batch, 'reject' | 'resolve'> = {
        reject: () => undefined,
        resolve: () => undefined,
      }

      const done = new Promise<void>((resolve, reject) => {
        settle.resolve = resolve
        settle.reject = reject
      })

      const batch: Batch = {
        ...settle,
        done,
        entries: [],
        timer: setTimeout(() => send(self, batches, key), per_ms),
        unregister: () => undefined,
      }

      batch.unregister = registerDisposer(owner, () => {
        send(self, batches, key)

        return batch.done
      }, foundationScope)

      batches.set(key, batch)

      return batch
    }

    return async call => {
      checkSignal(call.context.signal)

      const [entries] = call.params as [T[]]
      const owner = scope.ownerOf(call.self)
      const batches = batchesOf(owner)
      const touched = new Set<Batch>()

      entries.forEach(entry => {
        const key = groupOf(DECORATOR, by, [entry]) ?? ALL_ENTRIES
        const batch = batches.get(key) ?? open(call.self, owner, batches, key)

        batch.entries.push(entry)
        touched.add(batch)

        if (batch.entries.length >= size) send(call.self, batches, key)
      })

      await Promise.all([...touched].map(({ done }) => done))
    }
  }
}

/**
 * @description Collects the entries of every call into batches and calls the method once per batch: when a
 * batch reaches `amount` entries, or `per_ms` after its first entry. With `by`, each group gets its own
 * batches; without it, all entries share one. `by` takes one entry and returns a string, else the call throws
 * `TypeFailure`. State is per instance (per class for a static method). A call
 * resolves once every batch holding its entries is sent, and rejects with the error of a batch that failed.
 * `TsFoundation.dispose()` (or `dispose(instance)`) sends the open batches at once; entries still buffered when
 * the process exits without it are lost.
 *
 * With `shared`, entries go to the `QueueStore` set with `TsFoundation.setStore`, under `{ name: shared }`,
 * so they survive any exit and every process sends batches of them. A call resolves once its entries are
 * pushed; a push that fails rejects with `StoreFailure`, entries JSON cannot encode or no store registered
 * reject with `TypeFailure`. A process sends `per_ms` after its first push since its last send, or at once when
 * its pushes reach `amount`; a send claims up to `amount` entries pushed by any process, entries of a dead
 * process included, and sends them in batches per group. The claim lasts `ttl_ms` and is
 * extended while the method runs. Entries are removed once the method settles: a rejection is neither
 * reported nor retried, so stack `Method.TryCatch` and `Method.Retry` under `Bulk`. Delivery is at
 * least once (a process that dies mid-send, or a failed acknowledgement, lets the batch be sent again) and
 * unordered across processes, so the method must accept a repeated entry. The method is called with the
 * instance of the latest call in the process. Leftovers wait for the next send of any process.
 * `TsFoundation.dispose()` stops the timers and waits for a send in flight; queued entries stay.
 *
 * With a telemetry hook in its scope, each send is a span of its own, `bulk <Class.method>`, starting a new trace
 * rather than joining the call that queued the batch's first entry, long ended by then: it holds the `bulk.sent`
 * event and the spans the method opens, and ends with an error when the send fails.
 *
 * @example
 *
 * ```ts
 * class Analytics {
 *
 *   @Method.Bulk<Event>({
 *     amount: 100,
 *     by: event => event.app_id,
 *     per_ms: 1_000,
 *   })
 *   async send (events: Event[]): Promise<void> { … }
 *
 *   @Method.Bulk<Event>({
 *     amount: 500,
 *     shared: 'analytics.events',
 *   })
 *   @Method.TryCatch({
 *     logging: {
 *       args: (events: Event[]) => ({ count: events.length }),
 *     },
 *   })
 *   @Method.Retry({ count: 3 })
 *   async store (events: Event[]): Promise<void> { … }
 *
 * }
 * ```
 */
export function Bulk<T = never> (args?: Checkbox<BulkArgs<T>>): BulkDecorator<T>
export function Bulk<T = never> (args: SharedBulkArgs<T>): BulkDecorator<T>
export function Bulk<T = never> (
  args?: Checkbox<BulkArgs<T>> | SharedBulkArgs<T>,
): BulkDecorator<T> {
  return decorate(buildBulk(args))
}

/**
 * @description The function form of `Method.Bulk`: `Fn.Bulk(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function BulkFn<T = never> (args?: Checkbox<BulkArgs<T>>): BulkFnDecorator<T>
export function BulkFn<T = never> (args: SharedBulkArgs<T>): BulkFnDecorator<T>
export function BulkFn<T = never> (
  args?: Checkbox<BulkArgs<T>> | SharedBulkArgs<T>,
): BulkFnDecorator<T> {
  return decorateFn(buildBulk(args))
}
