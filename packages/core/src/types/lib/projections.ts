import * as Core from './core'
import { Projection } from './projection'

/**
 * @description `Projection` of the core `Select`: the selected fields, without function-valued ones.
 *
 * @example
 *
 * ```ts
 * import { Projections } from '@ts-foundation/core'
 *
 * type User = { id: number, name: string, save: () => void }
 *
 * type TSelect = Projections.Select<{ id: unknown, save: unknown }, User>
 * // { id: number }
 *
 * ```
 */
export type Select<
  TSelect extends object,
  TFrom extends { [k in keyof TSelect]: any }
> = Projection<
  Core.Select<TSelect, TFrom>
>

/**
 * @description `Projection` of the core `Subtract`: the remaining fields, without function-valued ones.
 *
 * @example
 *
 * ```ts
 * import { Projections } from '@ts-foundation/core'
 *
 * type User = { id: number, name: string, save: () => void }
 *
 * type TSubtract = Projections.Subtract<{ name: unknown }, User>
 * // { id: number }
 *
 * ```
 */
export type Subtract<
  TSubtract extends object,
  TFrom extends { [k in keyof TSubtract]: any }
> = Projection<
  Core.Subtract<TSubtract, TFrom>
>

/**
 * @description `Projection` of the core `Override`.
 *
 * @example
 *
 * ```ts
 * import { Projections } from '@ts-foundation/core'
 *
 * type User = { created_at: Date, id: number, save: () => void }
 *
 * type TOverride = Projections.Override<{ created_at: string }, User>
 * // { created_at: string, id: number }
 *
 * ```
 */
export type Override<
  TFields extends object,
  TFrom extends { [K in keyof TFields]: unknown }
> = Projection<
  Core.Override<TFields, TFrom>
>

/**
 * @description `Projection` of the core `Extend`.
 *
 * @example
 *
 * ```ts
 * import { Projections } from '@ts-foundation/core'
 *
 * type User = { id: number, save: () => void }
 *
 * type TExtend = Projections.Extend<{ deleted_at: Date }, User>
 * // { deleted_at: Date, id: number }
 *
 * ```
 */
export type Extend<
  TFields extends object,
  TFrom extends object
> = Projection<
  Core.Extend<TFields, TFrom>
>
