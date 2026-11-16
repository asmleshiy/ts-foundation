import { registrations } from './registry'
import { registerStores } from './stores-registry'
import { TsFoundationSetupArgs } from './types'

/**
 * @description Library-wide controls.
 *
 * @example
 *
 * ```ts
 * import { TsFoundation } from '@ts-foundation/core'
 *
 * process.once('SIGTERM', async () => {
 *   await TsFoundation.dispose() // sends buffered BulkEmitter batches, settles queued Throttle calls
 *   process.exit(0)
 * })
 * ```
 */
export abstract class TsFoundation {

  /**
   * @description Settles the state the library holds in memory, for one instance or for all of them: buffered
   * batches are sent, queued calls are canceled. Resolves once everything has settled; never rejects.
   */
  /**
   * @description Sets library-wide defaults. `stores` replaces the default stores it names (a store named as
   * `undefined` is removed) and keeps the others; decorators read them at call time, so `setup` may run before
   * or after the modules that use them are loaded.
   *
   * @example
   *
   * ```ts
   * TsFoundation.setup({
   *   stores: {
   *     cache: new MemoryCacheStore(),
   *     lock: new MemoryLockStore(),
   *   },
   * })
   * ```
   */
  static setup = (args: TsFoundationSetupArgs): void => {
    const { stores } = args

    if (stores) registerStores(stores)
  }

  static dispose = async (instance?: object): Promise<void> => {
    const all = registrations()
    const due = [...all].filter(({ owner }) => instance === undefined || owner === instance)

    due.forEach(registration => all.delete(registration))

    await Promise.allSettled(due.map(async ({ dispose }) => dispose()))
  }

}
