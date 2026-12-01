import { TypeFailure } from '../../exceptions'
import {
  DeepImmutable,
  DeepProjection,
  FlipSchema,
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

const isOwnField = (data: object, key: PropertyKey): boolean => Object.prototype.propertyIsEnumerable.call(data, key)

const enter = (value: object, path: Set<object>, name: string): void => {
  if (path.has(value)) {
    throw new TypeFailure({ message: `${ name } takes data without cycles: an object contains itself` })
  }

  path.add(value)
}

const projectValue = (value: unknown, path: Set<object>): unknown => {
  if (!isTraversable(value) || isLeaf(value)) return value

  enter(value, path, 'projection')

  const result = Array.isArray(value)
    ? value.map(entry => projectValue(entry, path))
    : Object.fromEntries(
      dataEntries(value)
        .sort(byKey)
        .map(([key, entry]) => [key, projectValue(entry, path)]),
    )

  path.delete(value)

  return result
}

const immutableValue = (value: unknown, path: Set<object>): unknown => {
  if (!isTraversable(value) || isLeaf(value)) return value

  enter(value, path, 'immutable')

  const result = Array.isArray(value)
    ? value.map(entry => immutableValue(entry, path))
    : Object.fromEntries(dataEntries(value).map(([key, entry]) => [key, immutableValue(entry, path)]))

  path.delete(value)

  return Object.freeze(result)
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
 * and `Map` are kept as they are. Data that contains itself throws `TypeFailure`.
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
> (data: TData): DeepImmutable<TData> => immutableValue(data, new Set()) as DeepImmutable<TData>

/**
 * @description A deep copy of the data fields, keys sorted. Arrays stay arrays with their items projected; built-ins
 * such as `Date` and `Map` are kept as they are. The result shares no object or array with the input. Data that
 * contains itself throws `TypeFailure`.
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
> (data: TData): DeepProjection<TData> => projectValue(data, new Set()) as DeepProjection<TData>

/**
 * @description A new object of the own fields of `data` named by `keys`, values kept by reference; `data` is not
 * changed. A key `data` lacks is skipped; function-valued fields count like any other.
 *
 * @example
 *
 * ```ts
 * import { pick } from '@ts-foundation/core'
 *
 * pick({ id: 1, name: 'Ann', secret: 'x' }, ['id', 'name']) // { id: 1, name: 'Ann' }
 *
 * ```
 */
export const pick = <
  T extends object,
  K extends keyof T
> (data: T, keys: readonly K[]): Pick<T, K> => {

  const entries = keys
    .filter(key => isOwnField(data, key))
    .map((key): [PropertyKey, unknown] => [key, data[key]])

  return Object.fromEntries(entries) as Pick<T, K>
}

/**
 * @description A new object of the own fields of `data` but `keys`, values kept by reference; `data` is not changed.
 * The counterpart of `pick`; function-valued fields count like any other.
 *
 * @example
 *
 * ```ts
 * import { omit } from '@ts-foundation/core'
 *
 * omit({ id: 1, name: 'Ann', secret: 'x' }, ['secret']) // { id: 1, name: 'Ann' }
 *
 * ```
 */
export const omit = <
  T extends object,
  K extends keyof T
> (data: T, keys: readonly K[]): Omit<T, K> => {

  const skipped = new Set<PropertyKey>(keys)

  const entries = Reflect
    .ownKeys(data)
    .filter(key => !skipped.has(key) && isOwnField(data, key))
    .map((key): [PropertyKey, unknown] => [key, data[key as keyof T]])

  return Object.fromEntries(entries) as Omit<T, K>
}
