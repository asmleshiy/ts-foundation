type Enumerate<
  N extends number,
  Values extends number[] = []
> = Values['length'] extends N
  ? Values[number]
  : Enumerate<N, [...Values, Values['length']]>

export type Nil = null | undefined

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

export type Difference<
  T1 extends object,
  T2 extends object
> = Combine<
  & Omit<T1, keyof T2>
  & Omit<T2, keyof T1>
>

export type Intersection<
  T1 extends object,
  T2 extends object
> = Omit<T2, keyof Difference<T1, T2>>

export type Merge<
  T1 extends object,
  T2 extends object
> = Combine<
  & Difference<T1, T2>
  & Intersection<T1, T2>
>

export type ObjectKeys<T> = {
  [K in keyof T]: T[K] extends Function ? never : K
}[keyof T] & string

export type ObjectValues<T> = T extends { [K in keyof T]: infer U }
  ? (U extends Function ? never : U)
  : never

export type Mutable<T> = {
  -readonly [P in keyof T]: T[P]
}

export type Reflect<T extends object> = {
  [K in keyof T]?: T[K]
}

export type Malformed<T extends object> = {
  [K in keyof T]?: unknown
}

export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends (infer U)[]
    ? DeepPartial<U>[]
    : T[P] extends object
      ? DeepPartial<T[P]>
      : T[P]
}

export type DeepReadonly<T> = {
  readonly [P in keyof T]: T[P] extends (infer U)[]
    ? DeepReadonly<U>[]
    : T[P] extends object
      ? DeepReadonly<T[P]>
      : T[P]
}

export type PickRest<T, K extends keyof T> = Pick<T, Exclude<keyof T, K>>

export type ExcludeExact<T, K extends keyof T> = Exclude<keyof T, K> & string

export type ExtractExact<T, K extends keyof T> = Extract<keyof T, K> & string

export type TypePicker<T, K extends T> = Extract<T, K> & string

export type TypeOmit<T, K extends T> = Exclude<T, K> & string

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

export type KeysSelector<T extends object> = Checkbox<{
  [K in ObjectKeys<T>]: true
}>

export type Dictionary<
  TKey extends string | number | symbol,
  TValue
> = {
  [key in TKey]?: TValue
}

export type Blueprint<T extends object = object> = Record<ObjectKeys<T>, undefined>

export type IntRange<F extends number, T extends number> = Exclude<Enumerate<T>, Enumerate<F>>

export type PercentType = IntRange<0, 101>

/**
 * @description This is the alternative way to define an enum.
 *
 * @example
 *
 * ```ts
 * import { Enum, ObjectValues } from '@ts-foundation/core'
 *
 * export const STATE = Object.freeze({
 *   Success: 'SUCCESS',
 *   Error: 'ERROR',
 * } as const satisfies Enum<Uppercase<string>>)
 * export type State = ObjectValues<typeof STATE>
 * export const STATES = Object.freeze(Object.values(STATE) satisfies readonly State[])
 * export const typeofState = (key: string): key is State => STATES.includes(key as State)
 *
 * ```
 */
export type Enum<T = string | number | boolean> = Record<Capitalize<string>, T>
