import { CacheStore, LockStore, RateStore } from '../../stores'

/**
 * @description The default stores decorators use for `shared` state; a store named as `undefined` is removed.
 */
export type TsFoundationStores = {
  cache?: CacheStore | undefined
  lock?: LockStore | undefined
  rate?: RateStore | undefined
}

export type TsFoundationSetupArgs = {
  stores?: TsFoundationStores
}
