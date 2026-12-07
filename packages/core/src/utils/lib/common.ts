import { TypeFailure } from '../../exceptions'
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

const shift = (value: number, digits: number): number => {
  const [mantissa, exponent = '0'] = String(value).split('e')

  return Number(`${ mantissa }e${ Number(exponent) + digits }`)
}

/**
 * @description `array` in consecutive slices of `size` items, the last one shorter when the length is not a
 * multiple of `size`; `[]` for an empty array. The slices are new arrays. A `size` that is not a positive integer
 * throws `TypeFailure`.
 *
 * @example
 *
 * ```ts
 * import { chunk } from '@ts-foundation/core'
 *
 * chunk([1, 2, 3, 4, 5], 2) // [[1, 2], [3, 4], [5]]
 *
 * ```
 */
export const chunk = <T> (array: readonly T[], size: number): T[][] => {
  if (!Number.isInteger(size) || size < 1) {
    throw new TypeFailure({ message: `chunk takes a positive integer size, got ${ size }` })
  }

  return Array.from(
    { length: Math.ceil(array.length / size) },
    (_, index) => array.slice(index * size, (index + 1) * size),
  )
}

/**
 * @description `value` rounded half away from zero to `digits` decimals. The decimal exponent is shifted instead of
 * multiplying, so `1.005` rounds to `1.01`, not `1`. `NaN`, infinities and `-0` come back as they are, and so does a
 * value too large to have decimals left. A `digits` that is not an integer from 0 to 100 throws `TypeFailure`.
 *
 * @example
 *
 * ```ts
 * import { round } from '@ts-foundation/core'
 *
 * round(1.005, 2) // 1.01
 * round(-2.5, 0) // -3
 *
 * ```
 */
export const round = (value: number, digits: number): number => {
  if (!Number.isInteger(digits) || digits < 0 || digits > 100) {
    throw new TypeFailure({ message: `round takes an integer digits from 0 to 100, got ${ digits }` })
  }

  if (!Number.isFinite(value) || value === 0) return value

  const shifted = shift(Math.abs(value), digits)

  if (!Number.isFinite(shifted)) return value

  return Math.sign(value) * shift(Math.round(shifted), -digits)
}
