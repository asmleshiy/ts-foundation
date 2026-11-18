import { TsFoundationStores } from './types'

export const STORES: unique symbol = Symbol.for('@ts-foundation/core/stores')

export const STORE_WAITERS: unique symbol = Symbol.for('@ts-foundation/core/store-waiters')

/**
 * @description Takes the store it waits for once registered; `true` when it did.
 */
type Waiter = () => boolean

type Holder = {
  [STORES]?: TsFoundationStores
  [STORE_WAITERS]?: Set<Waiter>
}

const registered = (): TsFoundationStores => {
  const holder = globalThis as Holder

  holder[STORES] ??= {}

  return holder[STORES]
}

const waiters = (): Set<Waiter> => {
  const holder = globalThis as Holder

  holder[STORE_WAITERS] ??= new Set()

  return holder[STORE_WAITERS]
}

/**
 * @description Replaces the stores named in `stores`, keeping the others.
 */
export const registerStores = (stores: TsFoundationStores): void => {
  Object.assign(registered(), stores)

  waiters().forEach(waiter => {
    if (waiter()) waiters().delete(waiter)
  })
}

/**
 * @description The registered store of a kind, read at call time; `undefined` when none is set.
 */
export const storeOf = <K extends keyof TsFoundationStores> (kind: K): TsFoundationStores[K] => registered()[kind]

/**
 * @description Calls `take` with the registered store of a kind: at once when one is set, otherwise once
 * `TsFoundation.setup` registers one; returns the function that stops waiting.
 */
export const whenStore = <K extends keyof TsFoundationStores> (
  kind: K,
  take: (store: NonNullable<TsFoundationStores[K]>) => void,
): () => void => {
  const waiter: Waiter = () => {
    const store = storeOf(kind)

    if (store === undefined) return false

    take(store)

    return true
  }

  if (waiter()) return () => undefined

  waiters().add(waiter)

  return () => { waiters().delete(waiter) }
}
