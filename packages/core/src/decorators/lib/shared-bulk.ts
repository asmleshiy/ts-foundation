import { TypeFailure } from '../../exceptions'
import { registerDisposer } from '../../lifecycle/lib/registry'
import { scopeOf, storeOf, TsFoundationScope } from '../../lifecycle/lib/scope'
import { QueueEntry, QueueStore, StoreKey } from '../../stores'
import { decodeValue, encodeValue } from '../../stores/lib/codec'

import { checkSignal } from './abort'
import { groupOf } from './by'
import { Invoke, Scope } from './decorate'
import { SharedBulkArgs } from './method.types'
import {
  checkPositive,
  checkSharedKey,
  DEFAULT_LEASE_MS,
  toStoreFailure,
} from './shared-lock'
import { recordEvent, traced } from './telemetry'

const DECORATOR = 'Method.Bulk'
const ALL_ENTRIES = ''

type Payload = {
  entry?: unknown
  group?: string
}

type Renewal = {
  stop: () => void
}

type Send = {
  entries: unknown[]
  foundation_scope: TsFoundationScope
  method: Invoke
  scope: Scope
  self: unknown
}

/**
 * @description Calls the method with one batch, on a later microtask, and records it as `bulk.sent`; with a
 * telemetry hook in the scope, inside a span of its own, `bulk <Class.method>`, starting a new trace.
 */
export const sendEntries = ({
  entries,
  foundation_scope: foundationScope,
  method,
  scope,
  self,
}: Send): Promise<void> => {
  const fn = scope.functionOf(self)

  let started = 0

  const sent = (error?: unknown): void => recordEvent(foundationScope, {
    decorator: DECORATOR,
    duration_ms: Date.now() - started,
    ...error === undefined ? {} : { error },
    function: fn,
    name: 'bulk.sent',
    scope: foundationScope.name,
    size: entries.length,
  })

  const send = async (): Promise<void> => {
    started = Date.now()

    try {
      await method({
        context: {},
        params: [entries],
        self,
      })
    }
    catch (e: unknown) {
      sent(e)

      throw e
    }

    sent()
  }

  return Promise
    .resolve()
    .then(async () => {
      const { telemetry } = foundationScope

      await (telemetry
        ? traced(telemetry, {
          attributes: {},
          function: fn,
          name: `bulk ${ fn }`,
          root: true,
          scope: foundationScope.name,
        }, send)
        : send())
    })
}

/**
 * @description `true` when the args ask for shared mode (`shared` given); then they are checked: `shared` must
 * be a non-empty string and `ttl_ms`, when given, a positive number, else `TypeFailure`.
 */
export const isSharedBulk = <T> (args: object | undefined): args is SharedBulkArgs<T> => {
  if (!args || !('shared' in args)) return false

  const { shared, ttl_ms } = args as Partial<SharedBulkArgs<T>>

  checkSharedKey(DECORATOR, shared)
  checkPositive(DECORATOR, 'ttl_ms', ttl_ms)

  return true
}

const queueOf = (shared: string, scope: TsFoundationScope): QueueStore => {
  const queue = storeOf('queue', scope)

  if (!queue) {
    throw new TypeFailure({
      message: `${ DECORATOR }({ shared: '${ shared }' }) needs a queue store: set one on the scope '${ scope.name }'`,
    })
  }

  return queue
}

const groupsOf = (claimed: QueueEntry[]): unknown[][] => {
  const groups = new Map<string, unknown[]>()

  claimed.forEach(({ value }) => {
    const payload = decodeValue(value)?.value as Payload | undefined

    if (!payload) return

    const group = payload.group ?? ALL_ENTRIES
    const entries = groups.get(group) ?? []

    entries.push(payload.entry)
    groups.set(group, entries)
  })

  return [...groups.values()]
}

/**
 * @description The shared-mode call of one decorated method: a call pushes its entries to the queue and
 * resolves; the process sends `per_ms` after its first push since its last send, or at once when its pushes
 * reach `amount`, claiming up to `amount` entries pushed by any process, as long as claims come back full.
 * Claims are extended every `ttl_ms / 3` while the method runs and acknowledged once it settles, resolved or
 * rejected. A store error while sending leaves the entries for a later claim.
 */
export const sharedBulk = <T> (args: SharedBulkArgs<T>, method: Invoke, scope: Scope): Invoke => {
  const {
    amount = 100,
    by,
    per_ms = 1_000,
    shared,
    ttl_ms = DEFAULT_LEASE_MS,
  } = args
  const foundationScope = scopeOf(DECORATOR, args.scope)
  const size = Math.max(1, amount)
  const key: StoreKey = { name: shared }

  let latest: unknown
  let pushed = 0
  let again = false
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let sending: Promise<void> | undefined
  let unregister: (() => void) | undefined

  const keepClaimed = (queue: QueueStore, ids: string[]): Renewal => {
    let stopped = false
    let renewal: ReturnType<typeof setTimeout> | undefined

    const schedule = (): void => {
      renewal = setTimeout(() => {
        void queue
          .extend({
            ids,
            key,
            ttl_ms,
          })
          .catch(() => undefined)
          .finally(() => {
            if (!stopped) schedule()
          })
      }, ttl_ms / 3)
    }

    schedule()

    return {
      stop: () => {
        stopped = true
        clearTimeout(renewal)
      },
    }
  }

  const sendBatch = async (queue: QueueStore, claimed: QueueEntry[]): Promise<void> => {
    const ids = claimed.map(({ id }) => id)
    const renewal = keepClaimed(queue, ids)
    const self = latest

    try {
      await Promise.allSettled(groupsOf(claimed).map(entries => sendEntries({
        entries,
        foundation_scope: foundationScope,
        method,
        scope,
        self,
      })))
    }
    finally {
      renewal.stop()
    }

    await queue
      .ack({
        ids,
        key,
      })
      .catch(() => undefined)
  }

  const drain = async (): Promise<void> => {
    const started = generation
    const queue = storeOf('queue', foundationScope)

    if (!queue) return

    for (;;) {
      const claimed = await queue
        .claim({
          key,
          limit: size,
          ttl_ms,
        })
        .catch((): QueueEntry[] => [])

      if (!claimed.length) return

      await sendBatch(queue, claimed)

      if (claimed.length < size || started !== generation) return
    }
  }

  const stop = (): Promise<void> | undefined => {
    unregister = undefined
    generation++
    again = false
    pushed = 0
    clearTimeout(timer)
    timer = undefined

    return sending
  }

  const track = (): void => {
    if (timer !== undefined || sending) {
      unregister ??= registerDisposer(scope.unit(), stop, foundationScope)

      return
    }

    unregister?.()
    unregister = undefined
  }

  const send = (): void => {
    clearTimeout(timer)
    timer = undefined
    pushed = 0

    if (sending) {
      again = true

      return
    }

    sending = drain().finally(() => {
      sending = undefined

      if (again) {
        again = false
        send()
      }

      track()
    })
    track()
  }

  const schedule = (count: number): void => {
    pushed += count

    if (pushed >= size) {
      send()

      return
    }

    timer ??= setTimeout(send, per_ms)
    track()
  }

  return async call => {
    checkSignal(call.context.signal)

    const [entries] = call.params as [T[]]
    const values = entries
      .map(entry => encodeValue({
        entry,
        group: groupOf(DECORATOR, by, [entry]),
      }))
      .filter((value): value is string => value !== undefined)

    if (values.length < entries.length) {
      throw new TypeFailure({ message: `${ DECORATOR }({ shared: '${ shared }' }) takes entries JSON can encode` })
    }

    if (!values.length) return

    const queue = queueOf(shared, foundationScope)

    try {
      await queue.push({
        key,
        values,
      })
    }
    catch (cause) {
      throw toStoreFailure({
        cause,
        decorator: DECORATOR,
        method: scope.name,
        shared,
      })
    }

    latest = call.self
    schedule(values.length)
  }
}
