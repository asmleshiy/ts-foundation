import type { BootstrapAppArgs } from '../types/bootstrap.types'

/**
 * @description Runs the hooks one at a time, in `priority` order, each stage once per app: a later call resolves
 * without running them, unless the earlier one failed.
 */
export interface BootstrapManager {
  created (args: BootstrapAppArgs): Promise<void>
  running (args: BootstrapAppArgs): Promise<void>
}
