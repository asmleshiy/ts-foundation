import type { ConfEnvInfo } from '../types/conf.types'

export interface ConfManager {
  envInfo (): ConfEnvInfo
}

/**
 * @description Reads a config registered with `ConfRegister` by its token; a token nothing registered throws.
 */
export interface ConfService {
  get<T> (token: symbol): T
}
