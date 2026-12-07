type Enumerate<
  N extends number,
  Values extends number[] = []
> = Values['length'] extends N
  ? Values[number]
  : Enumerate<N, [...Values, Values['length']]>

/**
 * @description `null` or `undefined`.
 *
 * @example
 *
 * ```ts
 * import { Nil } from '@ts-foundation/core'
 *
 * type MaybeId = number | Nil
 * // number | null | undefined
 *
 * ```
 */
export type Nil = null | undefined

/**
 * @description The values `Boolean()` reads as `false` that have a literal type; `NaN` has none.
 *
 * @example
 *
 * ```ts
 * import { Falsy } from '@ts-foundation/core'
 *
 * type Filled = Exclude<string | Nil, Falsy>
 * // string
 *
 * ```
 */
export type Falsy = false | 0 | 0n | '' | null | undefined

/**
 * @description Combine several object types into a single flatten type.
 *
 * @example
 *
 * ```ts
 * import { Combine } from '@ts-foundation/core'
 *
 * type Entity = {
 *   created_at: Date
 *   id: number
 * }
 *
 * type User = {
 *   email: string
 *   login: string
 *   password: string
 * }
 *
 * export type UserEntity = Combine<
 *   & Entity
 *   & User
 * >
 *
 * // Flatten UserEntity:
 * type TResult = {
 *   created_at: Date
 *   email: string
 *   id: number
 *   login: string
 *   password: string
 * }
 *
 * ```
 *
 * @description [IMPORTANT]: Combine is good for joining types but it's not good for resolving same fields with different types.
 *
 * @example
 *
 * ```ts
 * import { Combine } from '@ts-foundation/core'
 *
 * type T1 = {
 *   created_at: Date
 *   id: number
 * }
 *
 * type T2 = {
 *   created_at: number
 *   id: string
 * }
 *
 * type T3 = Combine<
 *   & T1
 *   & T2
 * >
 *
 * // Flatten T3:
 * type TResult = {
 *   created_at: Date & number
 *   id: never
 * }
 *
 * ```
 */
export type Combine<T> = {
  [K in keyof T]: T[K]
} & {}

/**
 * @description Return a new type with the fields of `TFrom` whose keys are present in `TSelect`.
 *
 * @example
 *
 * ```ts
 * import { Select } from '@ts-foundation/core'
 *
 * type User = {
 *   email: string
 *   login: string
 *   password: string
 * }
 *
 * export type UserCredentials = Select<
 *   {
 *     login: unknown
 *     password: unknown
 *   },
 *   User
 * >
 *
 * // Result of Select:
 * type TSelect = {
 *   login: string
 *   password: string
 * }
 *
 * ```
 */
export type Select<
  TSelect extends object,
  TFrom extends { [k in keyof TSelect]: any }
> = Pick<TFrom, keyof TSelect>

/**
 * @description Return a new type with the fields of `TFrom` whose keys are NOT present in `TSubtract`.
 *
 * @example
 *
 * ```ts
 * import { Subtract } from '@ts-foundation/core'
 *
 * type User = {
 *   email: string
 *   login: string
 *   password: string
 * }
 *
 * export type UserCredentials = Subtract<
 *   { email: unknown },
 *   User
 * >
 *
 * // Result of Subtract:
 * type TSubtract = {
 *   login: string
 *   password: string
 * }
 *
 * ```
 */
export type Subtract<
  TSubtract extends object,
  TFrom extends { [k in keyof TSubtract]: any }
> = Omit<TFrom, keyof TSubtract>

/**
 * @description Return a new type with the overridden fields types only if they are in the provided target type.
 *
 * @example
 *
 * ```ts
 * import { Override } from '@ts-foundation/core'
 *
 * type UserEntity = {
 *   created_at: Date
 *   id: number
 *   login: string
 *   password: string
 * }
 *
 * export type OtherUserEntity = Override<
 *   { created_at: number },
 *   UserEntity
 * >
 *
 * // Result of Override:
 * type TOverride = {
 *   created_at: number
 *   id: number
 *   login: string
 *   password: string
 * }
 *
 * ```
 */
export type Override<
  TFields extends object,
  TFrom extends { [K in keyof TFields]: any }
> = Combine<
  & Omit<TFrom, keyof Intersection<TFrom, TFields>>
  & Omit<TFields, keyof Difference<TFrom, TFields>>
>

/**
 * @description Return a new type with all the provided fields: overlapping fields take the provided types, new fields are added.
 *
 * @example
 *
 * ```ts
 * import { Extend } from '@ts-foundation/core'
 *
 * type UserEntity = {
 *   created_at: Date
 *   id: number
 *   login: string
 * }
 *
 * export type OtherUserEntity = Extend<
 *   {
 *     created_at: number
 *     deleted_at: number
 *   },
 *   UserEntity
 * >
 *
 * // Result of Extend:
 * type TExtend = {
 *   created_at: number
 *   deleted_at: number
 *   id: number
 *   login: string
 * }
 *
 * ```
 */
export type Extend<
  TFields extends object,
  TFrom extends object
> = Combine<
  & Omit<TFrom, keyof Intersection<TFrom, TFields>>
  & TFields
>

/**
 * @description Return a new type with the fields present in only one of the two types.
 *
 * @example
 *
 * ```ts
 * import { Difference } from '@ts-foundation/core'
 *
 * type A = { a: string, shared: number }
 * type B = { b: boolean, shared: string }
 *
 * type TDifference = Difference<A, B>
 * // { a: string, b: boolean }
 *
 * ```
 */
export type Difference<
  T1 extends object,
  T2 extends object
> = Combine<
  & Omit<T1, keyof T2>
  & Omit<T2, keyof T1>
>

/**
 * @description Return a new type with the fields present in both types, typed from the second one.
 *
 * @example
 *
 * ```ts
 * import { Intersection } from '@ts-foundation/core'
 *
 * type A = { a: string, shared: number }
 * type B = { b: boolean, shared: string }
 *
 * type TIntersection = Intersection<A, B>
 * // { shared: string }
 *
 * ```
 */
export type Intersection<
  T1 extends object,
  T2 extends object
> = Omit<T2, keyof Difference<T1, T2>>

/**
 * @description Return a new type with the fields of both types; the second type wins on shared fields.
 *
 * @example
 *
 * ```ts
 * import { Merge } from '@ts-foundation/core'
 *
 * type A = { a: string, shared: number }
 * type B = { b: boolean, shared: string }
 *
 * type TMerge = Merge<A, B>
 * // { a: string, b: boolean, shared: string }
 *
 * ```
 */
export type Merge<
  T1 extends object,
  T2 extends object
> = Combine<
  & Difference<T1, T2>
  & Intersection<T1, T2>
>

/**
 * @description Union of the keys of `T` whose values are not functions, as strings.
 *
 * @example
 *
 * ```ts
 * import { ObjectKeys } from '@ts-foundation/core'
 *
 * type Model = { id: number, name: string, save: () => void }
 *
 * type TKeys = ObjectKeys<Model>
 * // 'id' | 'name'
 *
 * ```
 */
export type ObjectKeys<T> = {
  [K in keyof T]: T[K] extends Function ? never : K
}[keyof T] & string

/**
 * @description Union of the value types of `T` that are not functions. Pairs with `Enum` for const-object enums.
 *
 * @example
 *
 * ```ts
 * import { ObjectValues } from '@ts-foundation/core'
 *
 * const STATE = { Success: 'SUCCESS', Error: 'ERROR' } as const
 *
 * type State = ObjectValues<typeof STATE>
 * // 'SUCCESS' | 'ERROR'
 *
 * ```
 */
export type ObjectValues<T> = T extends { [K in keyof T]: infer U }
  ? (U extends Function ? never : U)
  : never

/**
 * @description Return a new type with `readonly` removed from every field.
 *
 * @example
 *
 * ```ts
 * import { Mutable } from '@ts-foundation/core'
 *
 * type TMutable = Mutable<{ readonly id: number }>
 * // { id: number }
 *
 * ```
 */
export type Mutable<T> = {
  -readonly [P in keyof T]: T[P]
}

/**
 * @description Return a new type with every field optional.
 *
 * @example
 *
 * ```ts
 * import { Reflect } from '@ts-foundation/core'
 *
 * type TReflect = Reflect<{ id: number, name: string }>
 * // { id?: number, name?: string }
 *
 * ```
 */
export type Reflect<T extends object> = {
  [K in keyof T]?: T[K]
}

/**
 * @description Return a new type with every field optional and typed `unknown`, for input that is not validated yet.
 *
 * @example
 *
 * ```ts
 * import { Malformed } from '@ts-foundation/core'
 *
 * type TMalformed = Malformed<{ id: number, name: string }>
 * // { id?: unknown, name?: unknown }
 *
 * ```
 */
export type Malformed<T extends object> = {
  [K in keyof T]?: unknown
}

/**
 * @description Recursive `Partial`: every field at every level is optional.
 *
 * @example
 *
 * ```ts
 * import { DeepPartial } from '@ts-foundation/core'
 *
 * type TDeepPartial = DeepPartial<{ user: { id: number } }>
 * // { user?: { id?: number } }
 *
 * ```
 */
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends (infer U)[]
    ? DeepPartial<U>[]
    : T[P] extends object
      ? DeepPartial<T[P]>
      : T[P]
}

/**
 * @description Recursive `Readonly`: every field at every level is `readonly`.
 *
 * @example
 *
 * ```ts
 * import { DeepReadonly } from '@ts-foundation/core'
 *
 * type TDeepReadonly = DeepReadonly<{ user: { id: number } }>
 * // { readonly user: { readonly id: number } }
 *
 * ```
 */
export type DeepReadonly<T> = {
  readonly [P in keyof T]: T[P] extends (infer U)[]
    ? DeepReadonly<U>[]
    : T[P] extends object
      ? DeepReadonly<T[P]>
      : T[P]
}

/**
 * @description Return a new type without the given keys; unlike `Omit`, the keys must exist on `T`.
 *
 * @example
 *
 * ```ts
 * import { PickRest } from '@ts-foundation/core'
 *
 * type User = { id: number, login: string, password: string }
 *
 * type TPickRest = PickRest<User, 'password'>
 * // { id: number, login: string }
 *
 * ```
 */
export type PickRest<T, K extends keyof T> = Pick<T, Exclude<keyof T, K>>

/**
 * @description Keys of `T` except the given ones, as strings; the keys must exist on `T`.
 *
 * @example
 *
 * ```ts
 * import { ExcludeExact } from '@ts-foundation/core'
 *
 * type User = { id: number, login: string, password: string }
 *
 * type TKeys = ExcludeExact<User, 'password'>
 * // 'id' | 'login'
 *
 * ```
 */
export type ExcludeExact<T, K extends keyof T> = Exclude<keyof T, K> & string

/**
 * @description The given keys of `T`, as strings; the keys must exist on `T`.
 *
 * @example
 *
 * ```ts
 * import { ExtractExact } from '@ts-foundation/core'
 *
 * type User = { id: number, login: string, password: string }
 *
 * type TKeys = ExtractExact<User, 'id' | 'login'>
 * // 'id' | 'login'
 *
 * ```
 */
export type ExtractExact<T, K extends keyof T> = Extract<keyof T, K> & string

/**
 * @description The given members of the union `T`, as strings; the members must belong to `T`.
 *
 * @example
 *
 * ```ts
 * import { TypePicker } from '@ts-foundation/core'
 *
 * type Action = 'CASCADE' | 'NO ACTION' | 'RESTRICT' | 'SET NULL'
 *
 * type TPicked = TypePicker<Action, 'CASCADE' | 'SET NULL'>
 * // 'CASCADE' | 'SET NULL'
 *
 * ```
 */
export type TypePicker<T, K extends T> = Extract<T, K> & string

/**
 * @description The members of the union `T` except the given ones, as strings; the members must belong to `T`.
 *
 * @example
 *
 * ```ts
 * import { TypeOmit } from '@ts-foundation/core'
 *
 * type Action = 'CASCADE' | 'NO ACTION' | 'RESTRICT' | 'SET NULL'
 *
 * type TRest = TypeOmit<Action, 'RESTRICT'>
 * // 'CASCADE' | 'NO ACTION' | 'SET NULL'
 *
 * ```
 */
export type TypeOmit<T, K extends T> = Exclude<T, K> & string

/**
 * @description Exactly one of `Keys` is set; the others must be absent. Fields outside `Keys` are unchanged.
 *
 * @example
 *
 * ```ts
 * import { Toggle } from '@ts-foundation/core'
 *
 * type Target = Toggle<{ cpa: number, roas: number }>
 *
 * const a: Target = { cpa: 10 } // ok
 * const b: Target = { cpa: 10, roas: 2 } // error
 *
 * ```
 */
export type Toggle<
  T extends object,
  Keys extends keyof T = keyof T
> =
  & Pick<T, Exclude<keyof T, Keys>>
  & {
    [K in Keys]-?: Combine<
      & Required<Pick<T, K>>
      & Partial<Record<Exclude<Keys, K>, undefined>>
    >
  }[Keys]

/**
 * @description At least one of `Keys` is required. Fields outside `Keys` are unchanged.
 *
 * @example
 *
 * ```ts
 * import { Checkbox } from '@ts-foundation/core'
 *
 * type RetryArgs = Checkbox<{ count: number, delay_ms: number }>
 *
 * const a: RetryArgs = { count: 3 } // ok
 * const b: RetryArgs = {} // error
 *
 * ```
 */
export type Checkbox<
  T extends object,
  Keys extends keyof T = keyof T
> =
  & Pick<T, Exclude<keyof T, Keys>>
  & {
    [K in Keys]-?: Combine<
      & Required<Pick<T, K>>
      & Partial<Pick<T, Exclude<Keys, K>>>
    >
  }[Keys]

/**
 * @description A non-empty `{ [key]: true }` selection over the data keys of `T`.
 *
 * @example
 *
 * ```ts
 * import { KeysSelector } from '@ts-foundation/core'
 *
 * type Report = { clicks: number, impressions: number, spend: number }
 *
 * const fields: KeysSelector<Report> = { clicks: true, spend: true }
 *
 * ```
 */
export type KeysSelector<T extends object> = Checkbox<{
  [K in ObjectKeys<T>]: true
}>

/**
 * @description A record whose every key is optional.
 *
 * @example
 *
 * ```ts
 * import { Dictionary } from '@ts-foundation/core'
 *
 * type Totals = Dictionary<'eu' | 'us', number>
 * // { eu?: number, us?: number }
 *
 * ```
 */
export type Dictionary<
  TKey extends string | number | symbol,
  TValue
> = {
  [key in TKey]?: TValue
}

/**
 * @description A record of the data keys of `T`, each `undefined`. With `satisfies`, it makes the compiler check a runtime list of every key.
 *
 * @example
 *
 * ```ts
 * import { Blueprint } from '@ts-foundation/core'
 *
 * type User = { id: number, login: string }
 *
 * const USER_KEYS = Object.keys({
 *   id: undefined,
 *   login: undefined,
 * } satisfies Blueprint<User>)
 *
 * ```
 */
export type Blueprint<T extends object = object> = Record<ObjectKeys<T>, undefined>

/**
 * @description Union of the integers from `F` up to, but not including, `T`.
 *
 * @example
 *
 * ```ts
 * import { IntRange } from '@ts-foundation/core'
 *
 * type Limit = IntRange<1, 5>
 * // 1 | 2 | 3 | 4
 *
 * ```
 */
export type IntRange<F extends number, T extends number> = Exclude<Enumerate<T>, Enumerate<F>>

/**
 * @description This is the alternative way to define an enum.
 *
 * @example
 *
 * ```ts
 * import { Enum, ObjectValues } from '@ts-foundation/core'
 *
 * export const State = {
 *   Success: 'SUCCESS',
 *   Error: 'ERROR',
 * } as const
 *
 * Object.freeze(State satisfies Enum<Uppercase<string>>)
 *
 * export type State = ObjectValues<typeof State> // 'SUCCESS' | 'ERROR'
 *
 * ```
 */
export type Enum<T = string | number | boolean> = Record<Capitalize<string>, T>
