import { isPromiseLike } from './promise'

export type Entry = {
  cached_at: number | undefined
  value: unknown
}

type Store<K> = {
  delete: (key: K) => boolean
  get: (key: K) => Entry | undefined
  set: (key: K, entry: Entry) => unknown
}

/**
 * @description `ttl_ms` when positive, otherwise no expiry.
 */
export const ttlOf = (ttl_ms: number | undefined): number => typeof ttl_ms === 'number' && ttl_ms > 0 ? ttl_ms : Infinity

/**
 * @description A pending promise (no cache time yet) is always fresh.
 */
export const isFresh = ({ cached_at }: Entry, ttl: number): boolean =>
  cached_at === undefined || Date.now() - cached_at < ttl

/**
 * @description How a fresh entry answers a call: a resolved result is a `hit`, a pending promise a `shared` run.
 */
export const answerOf = ({ cached_at }: Entry): 'hit' | 'shared' => cached_at === undefined ? 'shared' : 'hit'

/**
 * @description Caches `value` under `key`: a value at once; a promise while pending, timed from when it
 * resolves, and dropped if it rejects.
 */
export const store = <K> (cache: Store<K>, key: K, value: unknown): void => {
  if (!isPromiseLike(value)) {
    cache.set(key, {
      cached_at: Date.now(),
      value,
    })

    return
  }

  const entry: Entry = {
    cached_at: undefined,
    value,
  }

  cache.set(key, entry)

  value.then(
    () => { entry.cached_at = Date.now() },
    () => {
      if (cache.get(key) === entry) cache.delete(key)
    },
  )
}
