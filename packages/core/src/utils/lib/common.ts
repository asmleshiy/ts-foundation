import { Nil } from '../../types'

/**
 * @description `value` is `null` or `undefined`.
 *
 * @example
 *
 * ```ts
 * import { isNil } from '@ts-foundation/core'
 *
 * isNil(null) // true
 * isNil(0) // false
 *
 * ```
 */
export const isNil = (value: unknown): value is Nil => value === null || value === undefined

/**
 * @description Resolve after `ms` milliseconds.
 *
 * @example
 *
 * ```ts
 * import { sleep } from '@ts-foundation/core'
 *
 * await sleep(1_000)
 *
 * ```
 */
export const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

/**
 * @description Truthiness that also understands text flags: the strings `'true'`, `'1'`, `'on'`, `'yes'` and `'ok'`
 * (any case) are `true`, other strings are `false`; a `Date` is `true` when it is valid.
 *
 * @example
 *
 * ```ts
 * import { isTrue } from '@ts-foundation/core'
 *
 * isTrue('YES') // true
 * isTrue('false') // false
 * isTrue(new Date('invalid')) // false
 *
 * ```
 */
export const isTrue = (value: unknown): boolean => {
  switch (typeof value) {
    case 'boolean': return value
    case 'string': return ['true', '1', 'on', 'yes', 'ok'].includes(String(value).toLocaleLowerCase())
    case 'number': return Boolean(value)
    case 'object': return value instanceof Date
      ? value.toString() !== new Date(NaN).toString()
      : Boolean(value)
    default: return Boolean(value)
  }
}

/**
 * @description `value` is within `[min, max)`: `min` included, `max` excluded.
 *
 * @example
 *
 * ```ts
 * import { inRange } from '@ts-foundation/core'
 *
 * inRange(200, 200, 300) // true
 * inRange(300, 200, 300) // false
 *
 * ```
 */
export const inRange = (value: number, min: number, max: number): boolean => value >= min && value < max

/**
 * @description `array` is `null`, `undefined` or empty.
 *
 * @example
 *
 * ```ts
 * import { isNilOrEmpty } from '@ts-foundation/core'
 *
 * isNilOrEmpty([]) // true
 * isNilOrEmpty(undefined) // true
 * isNilOrEmpty([0]) // false
 *
 * ```
 */
export const isNilOrEmpty = <T> (array: readonly T[] | Nil): boolean => !Boolean(array?.length)
