import { TypeFailure } from '../../exceptions'

import { Registration, registrations } from './registry'
import { globalScope, isScope, TsFoundationScope } from './scope'
import {
  TsFoundationCacheSweepArgs,
  TsFoundationLoggerArgs,
  TsFoundationScopeArgs,
  TsFoundationScopes,
  TsFoundationStores,
  TsFoundationTelemetryArgs,
  TsFoundationTransformersArgs,
} from './types'

const isDue = ({ owner, scope }: Registration, target: object | undefined): boolean => {
  if (target === undefined) return true
  if (isScope(target)) return (scope ?? globalScope()) === target

  return owner === target
}

/**
 * @description The global scope, then each scope of `scopes` not already in, in order; anything but an array of
 * scopes throws `TypeFailure`.
 */
const scopesOf = (scopes: unknown): TsFoundationScope[] => {
  if (!Array.isArray(scopes) || !scopes.every(isScope)) {
    throw new TypeFailure({ message: 'TsFoundation.scopes takes an array of scopes made by TsFoundation.newScope' })
  }

  return [...new Set([globalScope(), ...scopes])]
}

/**
 * @description A builder setting every scope of `targets` with each call.
 */
const scopesBuilder = (targets: readonly TsFoundationScope[]): TsFoundationScopes => {
  const builder: TsFoundationScopes = Object.freeze({
    setLogger: (args: TsFoundationLoggerArgs): TsFoundationScopes => {
      targets.forEach(scope => scope.setLogger(args))

      return builder
    },
    setTelemetry: (args: TsFoundationTelemetryArgs): TsFoundationScopes => {
      targets.forEach(scope => scope.setTelemetry(args))

      return builder
    },
    setTransformers: (args: TsFoundationTransformersArgs): TsFoundationScopes => {
      targets.forEach(scope => scope.setTransformers(args))

      return builder
    },
  })

  return builder
}

/**
 * @description Library-wide controls. `setLogger`, `setTelemetry`, `setTransformers`, `setCacheSweep`, `setStore` and
 * `reset` configure the global scope, the scope of every decorator that names none, and return it for the next call;
 * `newScope` makes another scope; `scopes(list)` sets a logger, a telemetry hook and transformers on the global scope
 * and every scope of the list at once: one of each for a service's every scope.
 *
 * @example
 *
 * ```ts
 * import { Http, TsFoundation } from '@ts-foundation/core'
 *
 * TsFoundation
 *   .setLogger({ logger: { log: args => console.error(args) } })
 *   .setTransformers({ transformers: [Http.issueOf] })
 *   .setStore(redisStores({
 *     client: new Redis(process.env.REDIS_URL),
 *     prefix: 'billing:',
 *   }))
 *
 * TsFoundation
 *   .scopes([billing, mailer])
 *   .setTelemetry({ telemetry: otelTelemetry() })
 *
 * process.once('SIGTERM', async () => {
 *   await TsFoundation.dispose() // sends buffered Bulk batches, settles queued Throttle and Concurrency calls
 *   process.exit(0)
 * })
 * ```
 */
export abstract class TsFoundation {

  /**
   * @description Replaces how often the global scope's local caches drop their expired results from memory, every
   * 60 seconds until set; `every_ms: undefined` goes back to 60 seconds.
   */
  static setCacheSweep = (args: TsFoundationCacheSweepArgs): TsFoundationScope => globalScope().setCacheSweep(args)

  /**
   * @description Replaces the global scope's logger, the console until set; `logger: null` reports nothing,
   * `logger: undefined` goes back to the console.
   */
  static setLogger = (args: TsFoundationLoggerArgs): TsFoundationScope => globalScope().setLogger(args)

  /**
   * @description Replaces the global scope's stores it names, a store named as `undefined` being removed, and
   * keeps the others; it also takes a bundle such as `redisStores()`.
   */
  static setStore = (stores: TsFoundationStores): TsFoundationScope => globalScope().setStore(stores)

  /**
   * @description Replaces the global scope's telemetry hook, none until set; `telemetry: null` and
   * `telemetry: undefined` record nothing.
   */
  static setTelemetry = (args: TsFoundationTelemetryArgs): TsFoundationScope => globalScope().setTelemetry(args)

  /**
   * @description Replaces the global scope's issue transformers, none until set, which `Method.TryCatch` tries in
   * order on an error that is not an issue of the library; `transformers: []` and `transformers: undefined` try none.
   */
  static setTransformers = (args: TsFoundationTransformersArgs): TsFoundationScope => globalScope()
    .setTransformers(args)

  /**
   * @description Removes the global scope's logger, telemetry hook, transformers, cache sweep period and stores: the
   * console logger, no telemetry, no transformer, a 60-second sweep and no store again.
   */
  static reset = (): TsFoundationScope => globalScope().reset()

  /**
   * @description A builder whose `setLogger`, `setTelemetry` and `setTransformers` set the global scope and each scope
   * of `scopes` with the same value, a scope listed twice or the global scope listed once more being set once, and
   * return the builder for the next call. One telemetry hook set so is shared, its events telling the scopes apart by
   * name. An empty list is the global scope only; anything but an array of scopes throws `TypeFailure`. A setter's
   * own check (transformers an array of functions) throws on the global scope, before any other scope is set.
   */
  static scopes = (scopes: readonly TsFoundationScope[]): TsFoundationScopes => scopesBuilder(scopesOf(scopes))

  /**
   * @description A new scope named `name`, configured with the same builder, for a library, a module or a test that
   * needs a configuration of its own; without a logger, or a store of a kind, it uses the global scope's. A name
   * that is not a non-empty string throws `TypeFailure`.
   */
  static newScope = (args: TsFoundationScopeArgs): TsFoundationScope => new TsFoundationScope({
    ...args,
    parent: globalScope(),
  })

  /**
   * @description Settles the state the library holds in memory: buffered batches are sent, queued calls are
   * canceled, listeners stop. With an instance (or a class, or an `Fn` wrapper), the state held for it; with a
   * scope, the state of the decorators using it; without either, all of it. Resolves once everything has
   * settled; never rejects.
   */
  static dispose = async (target?: object): Promise<void> => {
    const all = registrations()
    const due = [...all].filter(registration => isDue(registration, target))

    due.forEach(registration => all.delete(registration))

    await Promise.allSettled(due.map(async ({ dispose }) => dispose()))
  }

}
