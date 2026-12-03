import type { apiKeys } from './api-key.table'

export type ApiKeyRow = typeof apiKeys.$inferSelect

/**
 * @description One use of a key, waiting in the `QueueStore`: `used_at` in epoch milliseconds, as JSON keeps it.
 */
export type ApiKeyTouchArgs = {
  id: string
  used_at: number
}
