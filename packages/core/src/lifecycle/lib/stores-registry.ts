import { TsFoundationStores } from './types'

export const STORES: unique symbol = Symbol.for('@ts-foundation/core/stores')

type Holder = {
  [STORES]?: TsFoundationStores
}

const registered = (): TsFoundationStores => {
  const holder = globalThis as Holder

  holder[STORES] ??= {}

  return holder[STORES]
}

/**
 * @description Replaces the stores named in `stores`, keeping the others.
 */
export const registerStores = (stores: TsFoundationStores): void => {
  Object.assign(registered(), stores)
}

/**
 * @description The registered store of a kind, read at call time; `undefined` when none is set.
 */
export const storeOf = <K extends keyof TsFoundationStores> (kind: K): TsFoundationStores[K] => registered()[kind]
