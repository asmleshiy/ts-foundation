import { Checkbox, Combine, ObjectKeys } from './core'

type Leaf =
  | ArrayBuffer
  | ArrayBufferView
  | Date
  | Error
  | Map<unknown, unknown>
  | Promise<unknown>
  | ReadonlyMap<unknown, unknown>
  | ReadonlySet<unknown>
  | RegExp
  | Set<unknown>
  | WeakMap<WeakKey, unknown>
  | WeakSet<WeakKey>

type Constructor = abstract new (...args: any[]) => unknown

type ValueKind<V> = 0 extends 1 & V
  ? 'data'
  : [Extract<V, Function>] extends [never]
    ? 'data'
    : [Exclude<Exclude<V, undefined>, Function>] extends [never]
      ? 'function'
      : 'mixed'

type KeyKind<T, K extends keyof T> = K extends string | number
  ? K extends 'prototype'
    ? T extends Constructor ? 'skip' : ValueKind<T[K]>
    : ValueKind<T[K]>
  : 'skip'

type DataKeys<T> = {
  [K in keyof T]-?: KeyKind<T, K> extends 'data' ? K : never
}[keyof T]

type MixedKeys<T> = {
  [K in keyof T]-?: KeyKind<T, K> extends 'mixed' ? K : never
}[keyof T]

type DeepProjectionValue<V> = V extends Leaf
  ? V
  : V extends readonly (infer U)[]
    ? DeepProjectionValue<U>[]
    : V extends object
      ? DeepProjection<V>
      : V

type DeepImmutableValue<V> = V extends Leaf
  ? V
  : V extends readonly (infer U)[]
    ? DeepImmutableValue<U>[]
    : V extends object
      ? DeepImmutable<V>
      : V

/**
 * @description Return a new type where every field also accepts `undefined`.
 *
 * @example
 *
 * ```ts
 * import { Undefinable } from '@ts-foundation/core'
 *
 * type TUndefinable = Undefinable<{ id: number }>
 * // { id: number | undefined }
 *
 * ```
 */
export type Undefinable<T extends object> = {
  [K in keyof T]: T[K] extends undefined
    ? T[K]
    : T[K] | undefined
}

/**
 * @description The data part of `T`, describing the plain object a projection function returns:
 *
 * - function-valued fields, methods, symbol keys and a class's `prototype` are dropped;
 * - a field that is a function or data (`(() => void) | string`) becomes optional, without the function members;
 * - `readonly` is removed, optional fields stay optional.
 *
 * Two cases a type cannot tell apart from data fields: getters and setters are kept by the type but skipped at
 * runtime, and TypeScript `private` / `protected` fields are hidden by the type but are ordinary properties at
 * runtime, so a projection copies them. Use `#private` for fields that must never be projected.
 *
 * @example
 *
 * ```ts
 * import { Projection } from '@ts-foundation/core'
 *
 * type User = { readonly id: number, name?: string, avatar: (() => string) | string, save: () => void }
 *
 * type TProjection = Projection<User>
 * // { id: number, name?: string, avatar?: string }
 *
 * ```
 */
export type Projection<
  T extends object
> = Combine<
  & { -readonly [K in keyof T as K extends DataKeys<T> ? K : never]: T[K] }
  & { -readonly [K in keyof T as K extends MixedKeys<T> ? K : never]?: Exclude<T[K], Function> }
>

/**
 * @description `Projection` applied at every level, through arrays and optional fields. Built-ins such as `Date`,
 * `Map`, `Set`, `RegExp`, `Error`, `Promise` and binary buffers are kept as they are.
 *
 * @example
 *
 * ```ts
 * import { DeepProjection } from '@ts-foundation/core'
 *
 * type Order = { created: Date, items: { id: number, total: () => number }[], save: () => void }
 *
 * type TDeepProjection = DeepProjection<Order>
 * // { created: Date, items: { id: number }[] }
 *
 * ```
 */
export type DeepProjection<T extends object> = Combine<
  & { -readonly [K in keyof T as K extends DataKeys<T> ? K : never]: DeepProjectionValue<T[K]> }
  & { -readonly [K in keyof T as K extends MixedKeys<T> ? K : never]?: DeepProjectionValue<Exclude<T[K], Function>> }
>

/**
 * @description `Projection` with every field `readonly`.
 *
 * @example
 *
 * ```ts
 * import { Immutable } from '@ts-foundation/core'
 *
 * type TImmutable = Immutable<{ id: number, save: () => void }>
 * // { readonly id: number }
 *
 * ```
 */
export type Immutable<T extends object> = Combine<
  Readonly<Projection<T>>
>

/**
 * @description `Immutable` applied at every level, through arrays and optional fields. Built-ins are kept as they
 * are, like in `DeepProjection`.
 *
 * @example
 *
 * ```ts
 * import { DeepImmutable } from '@ts-foundation/core'
 *
 * type TDeepImmutable = DeepImmutable<{ created: Date, user: { id: number } }>
 * // { readonly created: Date, readonly user: { readonly id: number } }
 *
 * ```
 */
export type DeepImmutable<T extends object> = Combine<
  & { readonly [K in keyof T as K extends DataKeys<T> ? K : never]: DeepImmutableValue<T[K]> }
  & { readonly [K in keyof T as K extends MixedKeys<T> ? K : never]?: DeepImmutableValue<Exclude<T[K], Function>> }
>

/**
 * @description Rename the fields of `T` by a `{ from: to }` schema; fields missing from the schema are dropped.
 *
 * @example
 *
 * ```ts
 * import { SwitchSchema } from '@ts-foundation/core'
 *
 * type TSwitchSchema = SwitchSchema<{ userId: string }, { userId: 'user_id' }>
 * // { user_id: string }
 *
 * ```
 */
export type SwitchSchema<
  T extends object,
  TSchema extends Record<(keyof T | string), string>
> = Projection<{
  -readonly [K in keyof TSchema as TSchema[K]]: K extends keyof T ? T[K] : never
}>

/**
 * @description Swap the keys and values of a schema.
 *
 * @example
 *
 * ```ts
 * import { FlipSchema } from '@ts-foundation/core'
 *
 * type TFlipSchema = FlipSchema<{ userId: 'user_id' }>
 * // { readonly user_id: 'userId' }
 *
 * ```
 */
export type FlipSchema<
  T extends Record<string, string>
> = Readonly<
  Projection<{
    [K in keyof T as T[K]]: K
  }>
>

/**
 * @description A non-empty selection of the data keys of `T`, each mapped to `undefined`.
 *
 * @example
 *
 * ```ts
 * import { Lens } from '@ts-foundation/core'
 *
 * type User = { id: number, name: string, save: () => void }
 *
 * const a: Lens<User> = { id: undefined } // ok
 * const b: Lens<User> = {} // error
 *
 * ```
 */
export type Lens<
  T extends object
> = Checkbox<
  Record<ObjectKeys<T>, undefined>
>

/**
 * @description The fields of `TData` picked by a lens, each possibly `undefined`.
 *
 * @example
 *
 * ```ts
 * import { LensProjection } from '@ts-foundation/core'
 *
 * type User = { id: number, name: string }
 *
 * type TLensProjection = LensProjection<User, { id: undefined }>
 * // { id: number | undefined }
 *
 * ```
 */
export type LensProjection<
  TData extends object,
  TLens extends Record<string, undefined>
> = Undefinable<
  Projection<{
    [K in keyof TLens]: K extends keyof TData
      ? TData[K]
      : never
  }>
>

/**
 * @description Entries grouped by a string key.
 *
 * @example
 *
 * ```ts
 * import { GroupBy } from '@ts-foundation/core'
 *
 * type TGroupBy = GroupBy<{ id: number }, 'even' | 'odd'>
 * // { even: { id: number }[], odd: { id: number }[] }
 *
 * ```
 */
export type GroupBy<
  T extends object,
  K extends string = string
> = Record<K, T[]>
