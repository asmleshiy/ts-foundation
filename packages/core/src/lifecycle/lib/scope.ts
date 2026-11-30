import { BoundDecorators, boundDecorators } from '../../decorators/lib/bound'
import { IssueTransformer, TypeFailure } from '../../exceptions'

import {
  Logger,
  Telemetry,
  TsFoundationCacheSweepArgs,
  TsFoundationLoggerArgs,
  TsFoundationStores,
  TsFoundationTelemetryArgs,
  TsFoundationTransformersArgs,
} from './types'

export const GLOBAL_SCOPE: unique symbol = Symbol.for('@ts-foundation/core/scope')

export const STORE_WAITERS: unique symbol = Symbol.for('@ts-foundation/core/store-waiters')

export const GLOBAL_NAME = 'global'

/**
 * @description How often local caches drop their expired results until a scope sets another period.
 */
export const CACHE_SWEEP_MS = 60_000 as const

const SCOPE_BRAND: unique symbol = Symbol.for('@ts-foundation/core/scope-brand')

/**
 * @description Takes the store it waits for once its scope has one; `true` when it did.
 */
type Waiter = () => boolean

type ScopeArgs = {
  name: string
  parent?: TsFoundationScope
}

type Holder = {
  [GLOBAL_SCOPE]?: TsFoundationScope
  [STORE_WAITERS]?: Set<Waiter>
}

const waiters = (): Set<Waiter> => {
  const holder = globalThis as Holder

  holder[STORE_WAITERS] ??= new Set()

  return holder[STORE_WAITERS]
}

/**
 * @description The logger of the global scope until another is set: each level to its `console` method, the
 * record's place and message first.
 */
export const consoleLogger: Logger = {
  log: ({ level, message, method, name, sender, ...details }) => {
    console[level](`${ sender }.${ method } ${ name }: ${ message }`, details)
  },
}

const checkCacheSweep = (every_ms: unknown): void => {
  if (every_ms === undefined) return
  if (typeof every_ms === 'number' && Number.isFinite(every_ms) && every_ms > 0) return

  throw new TypeFailure({ message: 'A TsFoundation scope takes a positive finite every_ms for its cache sweep' })
}

const checkTransformers = (transformers: unknown): void => {
  if (transformers === undefined) return
  if (Array.isArray(transformers) && transformers.every(transformer => typeof transformer === 'function')) return

  throw new TypeFailure({ message: 'setTransformers takes an array of functions or undefined as transformers' })
}

const notifyWaiters = (): void => {
  waiters().forEach(waiter => {
    if (waiter()) waiters().delete(waiter)
  })
}

/**
 * @description A named logger, telemetry hook, issue transformers and a store of each kind for the decorators using
 * it, set in builder style. A scope made by `TsFoundation.newScope({ name })` uses the global scope's logger,
 * transformers, or store of a kind, when it has none of its own. The name tells scopes apart in messages and log
 * records; it is not checked for uniqueness and does not change store keys.
 *
 * @example
 *
 * ```ts
 * // billing/scope.ts: one scope per module, imported by its files
 * export const billing = TsFoundation.newScope({ name: 'billing' })
 * export const { Method, Fn } = billing
 *
 * // billing/billing.module.ts: configured once, before or after the decorated classes load
 * billing.setStore(redisStores({
 *   client,
 *   prefix: 'billing:',
 * }))
 * ```
 */
export class TsFoundationScope {

  readonly name: string

  readonly #parent: TsFoundationScope | undefined

  readonly #stores: TsFoundationStores = {}

  #bound: BoundDecorators | undefined

  #cacheSweep: number | undefined

  #logger: Logger | null | undefined

  #telemetry: Telemetry | null | undefined

  #transformers: readonly IssueTransformer[] | undefined

  constructor ({ name, parent }: ScopeArgs) {
    if (typeof name !== 'string' || name === '') {
      throw new TypeFailure({ message: 'A TsFoundation scope takes a non-empty name' })
    }

    this.name = name
    this.#parent = parent
    Object.defineProperty(this, SCOPE_BRAND, { value: true })
  }

  /**
   * @description The scope's logger; without one, its parent's, and the console for the global scope; `undefined`
   * when it reports nothing (`logger: null`).
   */
  get logger (): Logger | undefined {
    if (this.#logger === null) return undefined

    return this.#logger ?? (this.#parent ? this.#parent.logger : consoleLogger)
  }

  /**
   * @description The scope's telemetry hook; without one, its parent's; `undefined` when it records nothing
   * (`telemetry: null`) or neither it nor the global scope has one.
   */
  get telemetry (): Telemetry | undefined {
    if (this.#telemetry === null) return undefined

    return this.#telemetry ?? this.#parent?.telemetry
  }

  /**
   * @description How often the scope's local caches drop their expired results, in milliseconds; without its own
   * period, its parent's, and 60 seconds for the global scope.
   */
  get cache_sweep_ms (): number {
    return this.#cacheSweep ?? this.#parent?.cache_sweep_ms ?? CACHE_SWEEP_MS
  }

  /**
   * @description The scope's issue transformers; without its own, its parent's; none for the global scope until set.
   */
  get transformers (): readonly IssueTransformer[] {
    return this.#transformers ?? this.#parent?.transformers ?? []
  }

  /**
   * @description The `Method` decorators bound to this scope: each takes the scope unless its args name another.
   */
  get Method (): BoundDecorators['Method'] {
    return this.#decorators().Method
  }

  /**
   * @description The `Fn` wrappers bound to this scope: each takes the scope unless its args name another.
   */
  get Fn (): BoundDecorators['Fn'] {
    return this.#decorators().Fn
  }

  /**
   * @description The scope's store of a kind, or else its parent's; `undefined` when neither has one.
   */
  store<K extends keyof TsFoundationStores> (kind: K): TsFoundationStores[K] {
    return this.#stores[kind] ?? this.#parent?.store(kind)
  }

  /**
   * @description Replaces the logger decorators report to; `logger: null` reports nothing, `logger: undefined`
   * goes back to the parent scope's, or the console for the global scope.
   */
  setLogger ({ logger }: TsFoundationLoggerArgs): this {
    this.#logger = logger

    return this
  }

  /**
   * @description Replaces the telemetry hook decorators record to; `telemetry: null` records nothing,
   * `telemetry: undefined` goes back to the parent scope's.
   */
  setTelemetry ({ telemetry }: TsFoundationTelemetryArgs): this {
    this.#telemetry = telemetry

    return this
  }

  /**
   * @description Replaces the transformers `Method.TryCatch` tries, in order, on an error that is not an issue of the
   * library, after its own `transform`; `transformers: []` tries none, `transformers: undefined` goes back to the
   * parent scope's. Anything but an array of functions or `undefined` throws `TypeFailure`.
   */
  setTransformers ({ transformers }: TsFoundationTransformersArgs): this {
    checkTransformers(transformers)
    this.#transformers = transformers === undefined ? undefined : Object.freeze([...transformers])

    return this
  }

  /**
   * @description Replaces how often the scope's local caches (`Instance` and `HashTable` with a `ttl_ms`) drop their
   * expired results from memory; `every_ms: undefined` goes back to the parent scope's, or 60 seconds for the global
   * scope. A sweep in progress keeps its wait, the next one takes the new period. Anything but a positive finite
   * number or `undefined` throws `TypeFailure`.
   */
  setCacheSweep ({ every_ms }: TsFoundationCacheSweepArgs): this {
    checkCacheSweep(every_ms)
    this.#cacheSweep = every_ms

    return this
  }

  /**
   * @description Replaces the stores it names, a store named as `undefined` being removed, and keeps the others.
   * Decorators read stores at call time, so a store may be set before or after the modules using it are loaded.
   */
  setStore (stores: TsFoundationStores): this {
    Object.assign(this.#stores, stores)
    notifyWaiters()

    return this
  }

  #decorators (): BoundDecorators {
    this.#bound ??= boundDecorators(this)

    return this.#bound
  }

  /**
   * @description Removes the scope's logger, telemetry hook, transformers, cache sweep period and stores, so it uses
   * its parent's again, or the console logger, no telemetry, no transformer, a 60-second sweep and no store for the
   * global scope.
   */
  reset (): this {
    this.#cacheSweep = undefined
    this.#logger = undefined
    this.#telemetry = undefined
    this.#transformers = undefined

    for (const kind of Object.keys(this.#stores) as (keyof TsFoundationStores)[]) {
      delete this.#stores[kind]
    }

    return this
  }

}

/**
 * @description The scope of every decorator that names none, shared by every copy of the package.
 */
export const globalScope = (): TsFoundationScope => {
  const holder = globalThis as Holder

  holder[GLOBAL_SCOPE] ??= new TsFoundationScope({ name: GLOBAL_NAME })

  return holder[GLOBAL_SCOPE]
}

export const isScope = (value: unknown): value is TsFoundationScope =>
  typeof value === 'object' && value !== null && (value as Partial<Record<typeof SCOPE_BRAND, unknown>>)[SCOPE_BRAND] === true

/**
 * @description The scope a decorator's `scope` option names, the global one when left out; anything but a scope
 * throws `TypeFailure`.
 */
export const scopeOf = (decorator: string, scope: unknown): TsFoundationScope => {
  if (scope === undefined) return globalScope()

  if (!isScope(scope)) {
    throw new TypeFailure({ message: `${ decorator } takes a scope made by TsFoundation.newScope` })
  }

  return scope
}

/**
 * @description The logger of a scope, the global one unless given, read at call time.
 */
export const loggerOf = (scope: TsFoundationScope = globalScope()): Logger | undefined => scope.logger

/**
 * @description The store of a kind of a scope, the global one unless given, read at call time.
 */
export const storeOf = <K extends keyof TsFoundationStores> (
  kind: K,
  scope: TsFoundationScope = globalScope(),
): TsFoundationStores[K] => scope.store(kind)

/**
 * @description Calls `take` with a scope's store of a kind: at once when it has one, otherwise once one is set;
 * returns the function that stops waiting.
 */
export const whenStore = <K extends keyof TsFoundationStores> (
  kind: K,
  take: (store: NonNullable<TsFoundationStores[K]>) => void,
  scope: TsFoundationScope = globalScope(),
): () => void => {
  const waiter: Waiter = () => {
    const store = scope.store(kind)

    if (store === undefined) return false

    take(store)

    return true
  }

  if (waiter()) return () => undefined

  waiters().add(waiter)

  return () => { waiters().delete(waiter) }
}
