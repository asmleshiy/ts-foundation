import { registerDisposer } from '../../lifecycle/lib/registry'
import { scopeOf } from '../../lifecycle/lib/scope'
import { Checkbox } from '../../types'

import { checkSignal } from './abort'
import {
  decorate,
  decorateFn,
  Wrap,
} from './decorate'
import {
  BulkEmitterArgs,
  BulkEmitterDecorator,
  BulkEmitterFnDecorator,
  SharedBulkEmitterArgs,
} from './method.types'
import { isSharedBulk, sharedBulkEmitter } from './shared-bulk-emitter'

type Batch = {
  done: Promise<void>
  entries: unknown[]
  reject: (e: unknown) => void
  resolve: () => void
  timer: ReturnType<typeof setTimeout>
  unregister: () => void
}

const ALL_ENTRIES: unique symbol = Symbol('all-entries')

const buildBulkEmitter = <T = never> (args?: Checkbox<BulkEmitterArgs<T>> | SharedBulkEmitterArgs<T>): Wrap => {
  if (isSharedBulk<T>(args)) {
    const shared = args

    return (method, scope) => sharedBulkEmitter(shared, method, scope)
  }

  const {
    amount = 100,
    group_by,
    per_ms = 1_000,
  } = args || {}
  const foundationScope = scopeOf('Method.BulkEmitter', args?.scope)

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

      Promise
        .resolve()
        .then(() => method({
          context: {},
          params: [batch.entries],
          self,
        }))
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
        const key = group_by ? group_by(entry) : ALL_ENTRIES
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
 * batch reaches `amount` entries, or `per_ms` after its first entry. With `group_by`, each key gets its own
 * batches; without it, all entries share one. State is per instance (per class for a static method). A call
 * resolves once every batch holding its entries is sent, and rejects with the error of a batch that failed.
 * `TsFoundation.dispose()` (or `dispose(instance)`) sends the open batches at once; entries still buffered when
 * the process exits without it are lost.
 *
 * With `shared`, entries go to the `QueueStore` set with `TsFoundation.setStore`, under `{ name: shared }`,
 * so they survive any exit and every process sends batches of them. A call resolves once its entries are
 * pushed; a push that fails rejects with `StoreFailure`, entries JSON cannot encode or no store registered
 * reject with `TypeFailure`. A process sends `per_ms` after its first push since its last send, or at once when
 * its pushes reach `amount`; a send claims up to `amount` entries pushed by any process, entries of a dead
 * process included, and sends them in batches per group. The claim lasts `ttl_ms` (30 s by default) and is
 * extended while the method runs. Entries are removed once the method settles: a rejection is neither
 * reported nor retried, so stack `Method.TryCatch` and `Method.Retry` under `BulkEmitter`. Delivery is at
 * least once (a process that dies mid-send, or a failed acknowledgement, lets the batch be sent again) and
 * unordered across processes, so the method must accept a repeated entry. The method is called with the
 * instance of the latest call in the process. Leftovers wait for the next send of any process.
 * `TsFoundation.dispose()` stops the timers and waits for a send in flight; queued entries stay.
 *
 * @example
 *
 * ```ts
 * class Analytics {
 *
 *   @Method.BulkEmitter<Event>({
 *     amount: 100,
 *     group_by: event => event.app_id,
 *     per_ms: 1_000,
 *   })
 *   async send (events: Event[]): Promise<void> { … }
 *
 *   @Method.BulkEmitter<Event>({
 *     amount: 500,
 *     shared: 'analytics.events',
 *   })
 *   @Method.TryCatch({
 *     entry: (events: Event[]) => ({ count: events.length }),
 *     logging: true,
 *   })
 *   @Method.Retry({ count: 3 })
 *   async store (events: Event[]): Promise<void> { … }
 *
 * }
 * ```
 */
export function BulkEmitter<T = never> (args?: Checkbox<BulkEmitterArgs<T>>): BulkEmitterDecorator<T>
export function BulkEmitter<T = never> (args: SharedBulkEmitterArgs<T>): BulkEmitterDecorator<T>
export function BulkEmitter<T = never> (
  args?: Checkbox<BulkEmitterArgs<T>> | SharedBulkEmitterArgs<T>,
): BulkEmitterDecorator<T> {
  return decorate(buildBulkEmitter(args))
}

/**
 * @description The function form of `Method.BulkEmitter`: `Fn.BulkEmitter(args)(fn)` returns a wrapper of `fn`'s
 * type that owns its state.
 */
export function BulkEmitterFn<T = never> (args?: Checkbox<BulkEmitterArgs<T>>): BulkEmitterFnDecorator<T>
export function BulkEmitterFn<T = never> (args: SharedBulkEmitterArgs<T>): BulkEmitterFnDecorator<T>
export function BulkEmitterFn<T = never> (
  args?: Checkbox<BulkEmitterArgs<T>> | SharedBulkEmitterArgs<T>,
): BulkEmitterFnDecorator<T> {
  return decorateFn(buildBulkEmitter(args))
}
