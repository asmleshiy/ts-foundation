import { StoreKey } from './types'

/**
 * @description A `Map` key for a `StoreKey`; a missing `id` differs from an empty one.
 */
export const memoryKey = ({ id, name }: StoreKey): string => JSON.stringify([name, id ?? null])

export const isExpired = (expires_at: number): boolean => Date.now() >= expires_at
