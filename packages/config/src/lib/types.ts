import { TsFoundationScope } from '@ts-foundation/core/lifecycle'
import { Combine } from '@ts-foundation/core/types'
import { SchemaClass } from '@ts-foundation/schema'

/**
 * @description Where variables are read from: `process.env` unless given.
 */
export type ConfigSource = Readonly<Record<string, string | undefined>>

/**
 * @description What `Config.register` gives: `get` reads the config on its first call and returns it from then on.
 */
export type ConfigHandle<T> = {
  get: () => T
  readonly of: SchemaClass<T>
}

export type RegisterArgs<T> = {

  /**
   * The config class, of `Field` decorators.
   */
  of: SchemaClass<T>

  /**
   * The scope the config belongs to, which `check`, `variables` and the docs can be limited to; the global scope
   * when left out.
   */
  scope?: TsFoundationScope

  /**
   * Where the variables are read from; `process.env` when left out.
   */
  source?: ConfigSource
}

/**
 * @description Which registered configs a call is about: those of `scope`, or every one.
 */
export type ScopeArgs = {

  /**
   * The scope whose configs the call is about; every registered config when left out.
   */
  scope?: TsFoundationScope
}

export type MarkdownArgs = Combine<
  & ScopeArgs
  & {

    /**
     * Adds an Example section, a `.env` text of the variables.
     *
     * @default true
     */
    example?: boolean
  }
>

/**
 * @description A config field reading a variable: its config class and property path, the scope it was registered
 * with, its type, and whether it is required, `with` naming the variables of the optional group it requires.
 */
export type ConfigReader = {
  config: string
  field: string
  required: boolean
  scope?: string
  type: string
  with?: string[]
}

/**
 * @description A variable read by the registered configs, as its first reader describes it: `conflict` when its
 * readers differ in type or in being required; `example` is the value a `.env` example gives it; `group` is the
 * optional group it belongs to; a `secret` variable has no default.
 */
export type ConfigVariable = {
  conflict: boolean
  default?: string
  description?: string
  example: string
  group?: string
  key: string
  readers: ConfigReader[]
  required: boolean
  secret: boolean
  type: string
  with?: string[]
}
