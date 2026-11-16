import { registerDisposer } from '../../lifecycle/lib/registry'
import { Checkbox } from '../../types'

import { decorate, ownerOf } from './decorate'
import { BulkEmitterArgs, BulkEmitterDecorator } from './method.types'

type Batch = {
  done: Promise<void>
  entries: unknown[]
  reject: (e: unknown) => void
  resolve: () => void
  timer: ReturnType<typeof setTimeout>
  unregister: () => void
}

const ALL_ENTRIES: unique symbol = Symbol('all-entries')

/**
 * @description Collects the entries of every call into batches and calls the method once per batch: when a
 * batch reaches `amount` entries, or `per_ms` after its first entry. With `group_by`, each key gets its own
 * batches; without it, all entries share one. State is per instance (per class for a static method). A call
 * resolves once every batch holding its entries is sent, and rejects with the error of a batch that failed.
 * `TsFoundation.dispose()` (or `dispose(instance)`) sends the open batches at once; entries still buffered when
 * the process exits without it are lost.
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
 * }
 * ```
 */
export function BulkEmitter<T = never> (args?: Checkbox<BulkEmitterArgs<T>>): BulkEmitterDecorator<T> {
  const {
    amount = 100,
    group_by,
    per_ms = 1_000,
  } = args || {}

  const size = Math.max(1, amount)

  return decorate(method => {
    const groups = new WeakMap<object, Map<PropertyKey, Batch>>()
    const detached = {}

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
        .then(() => method.call(self, batch.entries))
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
      })

      batches.set(key, batch)

      return batch
    }

    return async function (this: unknown, ...params: unknown[]): Promise<void> {
      const [entries] = params as [T[]]
      const owner = ownerOf(this, detached)
      const batches = batchesOf(owner)
      const touched = new Set<Batch>()

      entries.forEach(entry => {
        const key = group_by ? group_by(entry) : ALL_ENTRIES
        const batch = batches.get(key) ?? open(this, owner, batches, key)

        batch.entries.push(entry)
        touched.add(batch)

        if (batch.entries.length >= size) send(this, batches, key)
      })

      await Promise.all([...touched].map(({ done }) => done))
    }
  })
}
