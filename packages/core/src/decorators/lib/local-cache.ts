import { StoreFailure, TypeFailure } from '../../exceptions'
import { registerDisposer } from '../../lifecycle/lib/registry'
import {
  storeOf,
  TsFoundationScope,
  whenStore,
} from '../../lifecycle/lib/scope'
import { BusStore, BusUnsubscribe } from '../../stores'
import { fromJson, toJson } from '../../utils'

import { Entry, isFresh } from './cache'
import { unref } from './shared-interval'
import { checkSharedKey } from './shared-lock'
import { report } from './try-catch'

const DECORATOR = 'Method.forget'

/**
 * @description Tells this copy of the package's clears from the ones of other processes on the bus.
 */
const SENDER = crypto.randomUUID()

/**
 * @description The results one owner (an instance, a class for a static method, an `Fn` wrapper) holds for one
 * decorated method, by key.
 */
export type LocalCache = Map<string, Entry>

type LocalCacheArgs = {

  /**
   * Whether the keys are `by` values, which `Method.forget({ name, id })` names.
   */
  keyed: boolean
  name: string | undefined
  scope: TsFoundationScope
  ttl: number
}

export type ClearArgs = {
  id: string | undefined
  name: string
  scope: TsFoundationScope
}

/**
 * @description The caches of one decorated method, one per owner, held weakly.
 */
type Family = {
  caches: Set<WeakRef<LocalCache>>
  keyed: boolean
  name: string | undefined
  ttl: number
}

/**
 * @description The local caches of a scope: `families` with a `ttl_ms`, which the sweep walks, and `names`, whose
 * clears the scope's bus brings while `unlisten` is set.
 */
type Registry = {
  families: Set<Family>
  names: Map<string, Set<Family>>
  timer: ReturnType<typeof setTimeout> | undefined
  unlisten: (() => void) | undefined
  unregister: (() => void) | undefined
}

/**
 * @description A clear on the bus: `sender` is the copy of the package that published it.
 */
type Clear = {
  id?: string
  name: string
  sender: string
}

type Held = {
  family: Family
  ref: WeakRef<LocalCache>
  registry: Registry
}

const registries = new WeakMap<TsFoundationScope, Registry>()

const leave = ({ family, registry }: Omit<Held, 'ref'>): void => {
  const { name } = family

  registry.families.delete(family)

  if (name === undefined) return

  const named = registry.names.get(name)

  named?.delete(family)

  if (named && !named.size) registry.names.delete(name)
}

const finalizer = new FinalizationRegistry<Held>(({ family, ref, registry }) => {
  family.caches.delete(ref)

  if (!family.caches.size) {
    leave({
      family,
      registry,
    })
  }
})

const registryOf = (scope: TsFoundationScope): Registry => {
  const known = registries.get(scope)

  if (known) return known

  const created: Registry = {
    families: new Set(),
    names: new Map(),
    timer: undefined,
    unlisten: undefined,
    unregister: undefined,
  }

  registries.set(scope, created)

  return created
}

const sweep = ({ families }: Registry): void => {
  families.forEach(({ caches, ttl }) => {
    caches.forEach(ref => {
      const cache = ref.deref()

      cache?.forEach((entry, key) => {
        if (!isFresh(entry, ttl)) cache.delete(key)
      })
    })
  })
}

const halt = (registry: Registry): void => {
  clearTimeout(registry.timer)
  registry.timer = undefined
}

const schedule = (scope: TsFoundationScope, registry: Registry): void => {
  registry.timer = setTimeout(() => {
    sweep(registry)

    if (registry.families.size) {
      schedule(scope, registry)

      return
    }

    halt(registry)
    registry.unregister?.()
    registry.unregister = undefined
  }, scope.cache_sweep_ms)

  unref(registry.timer)
}

/**
 * @description Starts the scope's sweep unless it runs, until `TsFoundation.dispose(scope)` or until no cache with a
 * `ttl_ms` is left in the scope.
 */
const start = (scope: TsFoundationScope, registry: Registry): void => {
  if (registry.timer !== undefined) return

  schedule(scope, registry)

  registry.unregister = registerDisposer(scope, () => {
    registry.unregister = undefined
    halt(registry)
  }, scope)
}

const channelOf = (scope: TsFoundationScope): string => `ts-foundation.cache.forget.${ scope.name }`

const isClear = (value: unknown): value is Clear => {
  const { id, name, sender } = (value ?? {}) as Partial<Record<keyof Clear, unknown>>

  return typeof name === 'string' && typeof sender === 'string' && (id === undefined || typeof id === 'string')
}

const busFailure = (cause: unknown, channel: string): StoreFailure => new StoreFailure({
  cause,
  message: `${ DECORATOR }({ name }): the bus failed on '${ channel }'`,
  method: DECORATOR,
  sender: DECORATOR,
})

/**
 * @description Drops the caches the clears of other processes name, once the scope has a bus store, until
 * `TsFoundation.dispose(scope)`.
 */
const listen = (scope: TsFoundationScope, registry: Registry): void => {
  const channel = channelOf(scope)

  let stopped = false
  let unsubscribe: BusUnsubscribe | undefined

  const handler = async (message: string): Promise<void> => {
    const clear = fromJson<unknown>(message)

    if (!isClear(clear) || clear.sender === SENDER) return

    clearLocal({
      id: clear.id,
      name: clear.name,
      scope,
    })
  }

  const subscribe = (bus: BusStore): void => {
    void bus
      .subscribe({
        channel,
        handler,
      })
      .then(
        async stop => {
          if (stopped) await stop()
          else unsubscribe = stop
        },
        (cause: unknown) => report({
          decorator: DECORATOR,
          function: DECORATOR,
          picked: undefined,
          issue: busFailure(cause, channel),
          level: 'error',
          method: DECORATOR,
          scope,
          sender: DECORATOR,
        }),
      )
  }

  const cancel = whenStore('bus', subscribe, scope)

  registry.unlisten = registerDisposer(scope, async () => {
    stopped = true
    registry.unlisten = undefined
    cancel()
    await unsubscribe?.()
  }, scope)
}

const track = (scope: TsFoundationScope, family: Family, cache: LocalCache): void => {
  const registry = registryOf(scope)
  const ref = new WeakRef(cache)
  const { name, ttl } = family

  family.caches.add(ref)
  finalizer.register(cache, {
    family,
    ref,
    registry,
  })

  if (name !== undefined) {
    const named = registry.names.get(name) ?? new Set()

    named.add(family)
    registry.names.set(name, named)

    if (!registry.unlisten) listen(scope, registry)
  }

  if (ttl === Infinity) return

  registry.families.add(family)
  start(scope, registry)
}

/**
 * @description Throws `TypeFailure` for a cache declared with both `name` and `shared`, or a `name` that is not a
 * non-empty key without `{` or `}`; gives the name.
 */
export const nameOf = (decorator: string, args: object | undefined): string | undefined => {
  const { name, shared } = (args || {}) as Partial<Record<'name' | 'shared', unknown>>

  if (name === undefined) return undefined

  if (shared !== undefined) {
    throw new TypeFailure({ message: `${ decorator } takes name or shared, not both` })
  }

  checkSharedKey(decorator, name, 'name')

  return name
}

/**
 * @description The local caches of one decorated method: `cacheOf(owner)` gives the owner's, created on its first
 * call. With a finite `ttl`, each cache joins the scope's sweep, which drops its expired results every
 * `scope.cache_sweep_ms`; with a `name`, `Method.forget({ name })` reaches it. Neither keeps the owner alive.
 */
export const localCaches = ({ keyed, name, scope, ttl }: LocalCacheArgs): (owner: object) => LocalCache => {
  const caches = new WeakMap<object, LocalCache>()
  const tracked = ttl !== Infinity || name !== undefined
  const family: Family = {
    caches: new Set(),
    keyed,
    name,
    ttl,
  }

  return owner => {
    const known = caches.get(owner)

    if (known) return known

    const created: LocalCache = new Map()

    caches.set(owner, created)

    if (tracked) track(scope, family, created)

    return created
  }
}

/**
 * @description Drops every entry of the caches named `name` in the scope, or with `id` the entry `id` of those keyed
 * by `by`.
 */
export const clearLocal = ({ id, name, scope }: ClearArgs): void => {
  registries
    .get(scope)
    ?.names
    .get(name)
    ?.forEach(({ caches, keyed }) => {
      if (id !== undefined && !keyed) return

      caches.forEach(ref => {
        const cache = ref.deref()

        if (id === undefined) cache?.clear()
        else cache?.delete(id)
      })
    })
}

/**
 * @description Publishes a clear to the other processes on the scope's bus, when it has a bus store; a bus error
 * rejects with `StoreFailure`.
 */
export const publishClear = async ({ id, name, scope }: ClearArgs): Promise<void> => {
  const bus = storeOf('bus', scope)

  if (!bus) return

  const channel = channelOf(scope)
  const clear: Clear = {
    name,
    sender: SENDER,
    ...id === undefined ? {} : { id },
  }

  try {
    await bus.publish({
      channel,
      message: toJson(clear) as string,
    })
  }
  catch (cause) {
    throw busFailure(cause, channel)
  }
}
