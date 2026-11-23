import type { DebugEntry } from '../types/debug.types'

/**
 * @description Writes records through pino, below `DEBUG_LOG_LEVEL` dropped.
 */
export interface DebugService {
  debug (entry: DebugEntry): void
  error (entry: DebugEntry): void
  info (entry: DebugEntry): void
  warn (entry: DebugEntry): void
}
