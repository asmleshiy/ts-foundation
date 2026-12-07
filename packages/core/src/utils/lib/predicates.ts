/**
 * @description `value` is an object and not `null`: arrays, `Date`, `Map`, class instances and boxed primitives
 * included, functions not.
 *
 * @example
 *
 * ```ts
 * import { isObject } from '@ts-foundation/core'
 *
 * isObject([]) // true
 * isObject(null) // false
 *
 * ```
 */
export const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null

/**
 * @description `value` is a plain object, its prototype `Object.prototype` or `null`: an object literal, a spread,
 * a `JSON.parse` object, `Object.create(null)`. Not an array, a built-in such as `Date` or `Map`, a class instance,
 * or an object from another realm.
 *
 * @example
 *
 * ```ts
 * import { isPlainObject } from '@ts-foundation/core'
 *
 * isPlainObject({ id: 1 }) // true
 * isPlainObject(new Date()) // false
 *
 * ```
 */
export const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (!isObject(value)) return false

  const prototype: unknown = Object.getPrototypeOf(value)

  return prototype === Object.prototype || prototype === null
}

/**
 * @description `value` is a number other than `NaN`, `Infinity` and `-Infinity`; nothing is converted, so `'1'` is
 * not one.
 *
 * @example
 *
 * ```ts
 * import { isFiniteNumber } from '@ts-foundation/core'
 *
 * isFiniteNumber(1.5) // true
 * isFiniteNumber(Number.NaN) // false
 *
 * ```
 */
export const isFiniteNumber = (value: unknown): value is number => Number.isFinite(value)

/**
 * @description `value` is a `Date` holding a time, not an invalid one (`new Date('junk')`); nothing is parsed, so a
 * date string or a timestamp is not one.
 *
 * @example
 *
 * ```ts
 * import { isValidDate } from '@ts-foundation/core'
 *
 * isValidDate(new Date(0)) // true
 * isValidDate(new Date('junk')) // false
 *
 * ```
 */
export const isValidDate = (value: unknown): value is Date => {
  if (!(value instanceof Date)) return false

  try {
    return !Number.isNaN(value.getTime())
  }
  catch {
    return false
  }
}

/**
 * @description `value` is a Standard Schema: an object or a function, as an ArkType type is, carrying a `~standard`
 * object whose `validate` is a function.
 *
 * @example
 *
 * ```ts
 * import { isStandardSchema } from '@ts-foundation/core'
 *
 * isStandardSchema(z.string()) // true
 * isStandardSchema(type('string')) // true, a function
 * isStandardSchema((value: unknown) => value) // false
 *
 * ```
 */
export const isStandardSchema = (
  value: unknown,
): value is { readonly '~standard': { readonly validate: (value: unknown) => unknown } } => {
  if (typeof value !== 'object' && typeof value !== 'function') return false
  if (value === null || !('~standard' in value)) return false

  const standard: unknown = value['~standard']

  return typeof standard === 'object' && standard !== null && 'validate' in standard
    && typeof standard.validate === 'function'
}
