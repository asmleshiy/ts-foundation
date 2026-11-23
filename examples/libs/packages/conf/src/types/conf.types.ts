import { Type } from '@nestjs/common'
import { ConfigFactory, ConfigFactoryKeyHost } from '@nestjs/config'

export type ConfFactory<T extends object = object> = (() => T) & ConfigFactoryKeyHost<T>

/**
 * @description The variables the registered configs read (`envs`), those unset with no default to fall back to
 * (`missings`, so an optional feature is off), and a hash of their values (`state`) telling two processes'
 * environments apart without showing them.
 */
export type ConfEnvInfo = {
  envs: string[]
  missings: string[]
  state: string
}

export type ConfForFeatureArgs = {
  configs: ConfigFactory[]
}

export type ConfForRootArgs = {
  configs?: ConfigFactory[]
}

/**
 * @description `transform` reshapes the checked config into what Nest holds under `token`, once, on first read.
 */
export type ConfRegisterFromClassArgs<T extends object, R extends object = T> = {
  of: Type<T>
  token: symbol
  transform?: (config: T) => R
}
