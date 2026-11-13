import {
  DeepImmutable,
  DeepProjection,
  FlipSchema,
  GroupBy,
  Lens,
  LensProjection,
  Projections,
  SwitchSchema,
} from '../../types'

type Entry = [key: string, value: unknown]

const isFunction = (value: unknown): boolean => typeof value === 'function'

const isLeaf = (value: object): boolean => value instanceof Date
  || value instanceof RegExp
  || value instanceof Map
  || value instanceof Set
  || value instanceof WeakMap
  || value instanceof WeakSet
  || value instanceof Promise
  || value instanceof Error
  || value instanceof ArrayBuffer
  || ArrayBuffer.isView(value)

const isTraversable = (value: unknown): value is object => {
  if (isFunction(value)) return true

  return typeof value === 'object' && value !== null
}

const dataEntries = (value: object): Entry[] => Object
  .entries(value)
  .filter(([, entry]) => !isFunction(entry))

const byKey = ([a]: Entry, [b]: Entry): number => a.localeCompare(b)

const projectValue = (value: unknown): unknown => {
  if (!isTraversable(value) || isLeaf(value)) return value
  if (Array.isArray(value)) return value.map(projectValue)

  return Object.fromEntries(
    dataEntries(value)
      .sort(byKey)
      .map(([key, entry]) => [key, projectValue(entry)]),
  )
}

const immutableValue = (value: unknown): unknown => {
  if (!isTraversable(value) || isLeaf(value)) return value
  if (Array.isArray(value)) return Object.freeze(value.map(immutableValue))

  return Object.freeze(Object.fromEntries(
    dataEntries(value).map(([key, entry]) => [key, immutableValue(entry)]),
  ))
}

/**
 * @description The data fields present in only one of the two objects, keys sorted.
 *
 * @example
 *
 * ```ts
 * import { difference } from '@ts-foundation/core'
 *
 * difference({ a: 1, shared: 1 }, { b: 2, shared: 2 }) // { a: 1, b: 2 }
 *
 * ```
 */
export const difference = <
  T1 extends object,
  T2 extends object
> (a: T1, b: T2): Projections.Difference<T1, T2> => {

  const entries = [
    ...dataEntries(a).filter(([key]) => !Object.hasOwn(b, key)),
    ...dataEntries(b).filter(([key]) => !Object.hasOwn(a, key)),
  ]

  return Object.fromEntries(entries.sort(byKey)) as Projections.Difference<T1, T2>
}

/**
 * @description The data fields present in both objects, with the values of `b`, keys sorted.
 *
 * @example
 *
 * ```ts
 * import { intersection } from '@ts-foundation/core'
 *
 * intersection({ a: 1, shared: 1 }, { b: 2, shared: 2 }) // { shared: 2 }
 *
 * ```
 */
export const intersection = <
  T1 extends object,
  T2 extends object
> (a: T1, b: T2): Projections.Intersection<T1, T2> => {

  const entries = dataEntries(b)
    .filter(([key]) =>
      Object.hasOwn(a, key)
      && !isFunction(a[key as keyof T1]),
    )

  return Object.fromEntries(entries.sort(byKey)) as Projections.Intersection<T1, T2>
}

/**
 * @description The data fields of both objects, `b` winning on shared fields, keys sorted. A field whose winning
 * value is a function is dropped.
 *
 * @example
 *
 * ```ts
 * import { merge } from '@ts-foundation/core'
 *
 * merge({ a: 1, shared: 1 }, { b: 2, shared: 2 }) // { a: 1, b: 2, shared: 2 }
 *
 * ```
 */
export const merge = <
  T1 extends object,
  T2 extends object
> (a: T1, b: T2): Projections.Merge<T1, T2> => {

  const entries = [
    ...Object.entries(a).filter(([key]) => !Object.hasOwn(b, key)),
    ...Object.entries(b),
  ].filter(([, value]) => !isFunction(value))

  return Object.fromEntries(entries.sort(byKey)) as Projections.Merge<T1, T2>
}

/**
 * @description Rename the fields of `data` by a `{ from: to }` schema; unmapped and function-valued fields are
 * dropped.
 *
 * @example
 *
 * ```ts
 * import { switchSchema } from '@ts-foundation/core'
 *
 * switchSchema({ extra: true, userId: '42' }, { userId: 'user_id' } as const) // { user_id: '42' }
 *
 * ```
 */
export const switchSchema = <
  T extends object,
  TSchema extends Record<(keyof T | string), string>
> (data: T, schema: TSchema): SwitchSchema<T, TSchema> => {

  const entries = dataEntries(data)
    .filter(([key]) => Object.hasOwn(schema, key))
    .map(([key, value]) => [schema[key as keyof TSchema], value])

  return Object.fromEntries(entries) as SwitchSchema<T, TSchema>
}

/**
 * @description Swap the keys and values of a schema; the result is frozen.
 *
 * @example
 *
 * ```ts
 * import { flipSchema } from '@ts-foundation/core'
 *
 * flipSchema({ userId: 'user_id' } as const) // { user_id: 'userId' }
 *
 * ```
 */
export const flipSchema = <
  TSchema extends Record<string, string>
> (schema: TSchema): FlipSchema<TSchema> => {

  const entries = Object
    .entries(schema)
    .map(([key, value]) => [value, key])

  return Object.freeze(Object.fromEntries(entries)) as FlipSchema<TSchema>
}

/**
 * @description A deep, frozen copy of the data fields. Arrays stay arrays and are frozen too; built-ins such as `Date`
 * and `Map` are kept as they are.
 *
 * @example
 *
 * ```ts
 * import { immutable } from '@ts-foundation/core'
 *
 * const user = immutable({ tags: ['a'], save () {} })
 * // { tags: ['a'] }, frozen at every level
 *
 * ```
 */
export const immutable = <
  TData extends object
> (data: TData): DeepImmutable<TData> => immutableValue(data) as DeepImmutable<TData>

/**
 * @description A deep copy of the data fields, keys sorted. Arrays stay arrays with their items projected; built-ins
 * such as `Date` and `Map` are kept as they are. The result shares no object or array with the input.
 *
 * @example
 *
 * ```ts
 * import { projection } from '@ts-foundation/core'
 *
 * projection({ name: 'Ann', id: 1, save () {} }) // { id: 1, name: 'Ann' }
 *
 * ```
 */
export const projection = <
  TData extends object
> (data: TData): DeepProjection<TData> => projectValue(data) as DeepProjection<TData>

/**
 * @description The fields of `data` named by a lens; function-valued and missing fields are skipped.
 *
 * @example
 *
 * ```ts
 * import { lens } from '@ts-foundation/core'
 *
 * lens({ id: 1, name: 'Ann', secret: 'x' }, { id: undefined, name: undefined }) // { id: 1, name: 'Ann' }
 *
 * ```
 */
export const lens = <
  TData extends object,
  TLens extends Lens<TData> = Lens<TData>
> (data: TData, from: TLens): LensProjection<TData, TLens> => {

  const entries = Object
    .keys(from)
    .filter(key =>
      Object.hasOwn(data, key)
      && !isFunction(data[key as keyof TData]),
    )
    .map(key => [key, data[key as keyof TData]])

  return Object.fromEntries(entries) as LensProjection<TData, TLens>
}

/**
 * @description Group entries by a computed key, in their original order.
 *
 * @example
 *
 * ```ts
 * import { groupBy } from '@ts-foundation/core'
 *
 * groupBy([1, 2, 3].map(id => ({ id })), ({ id }) => id % 2 ? 'odd' : 'even')
 * // { odd: [{ id: 1 }, { id: 3 }], even: [{ id: 2 }] }
 *
 * ```
 */
export const groupBy = <
  T extends object,
  K extends string = string
> (entries: T[], by: (entry: T) => K): GroupBy<T, K> => {

  const groups = new Map<K, T[]>()

  for (const entry of entries) {
    const key = by(entry)

    groups.set(key, [...groups.get(key) ?? [], entry])
  }

  return Object.fromEntries(groups) as GroupBy<T, K>
}
