import { registrations } from './registry'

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
  static dispose = async (instance?: object): Promise<void> => {
    const all = registrations()
    const due = [...all].filter(({ owner }) => instance === undefined || owner === instance)

    due.forEach(registration => all.delete(registration))

    await Promise.allSettled(due.map(async ({ dispose }) => dispose()))
  }

}
