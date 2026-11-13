import { Enum, ObjectValues } from '../../types'

import { IssueCode } from './const'
import { IssueReasonCode, IssueReasonDecode } from './types'

const RESERVED_SCOPE_MAX = 9

const CODE_FORMAT = /^\d+\.\d+(?:\.\d+)?$/

/**
 * @description Split an issue code into its numeric parts.
 *
 * @example
 *
 * ```ts
 * import { issueReasonDecode } from '@ts-foundation/core'
 *
 * issueReasonDecode('3.401.11') // [3, 401, 11]
 *
 * ```
 */
export const issueReasonDecode = (value: string): IssueReasonDecode => {

  return value
    .split('.')
    .map(part => Number.parseInt(part, 10)) as IssueReasonDecode
}

/**
 * @description `value` is one of the codes in `codes`.
 *
 * @example
 *
 * ```ts
 * import { isCodeOf } from '@ts-foundation/core'
 *
 * const AppIssueCode = { PaymentDeclined: '10.1' } as const
 *
 * isCodeOf(AppIssueCode, '10.1') // true
 * isCodeOf(AppIssueCode, '2.4') // false
 *
 * ```
 */
export const isCodeOf = <T extends Enum<string>>(codes: T, value: unknown): value is ObjectValues<T> => {

  return Object
    .values(codes)
    .some(code => code === value)
}

/**
 * @description `key` is one of the library's issue codes.
 *
 * @example
 *
 * ```ts
 * import { typeofIssueCode } from '@ts-foundation/core'
 *
 * typeofIssueCode('2.4') // true
 * typeofIssueCode('10.1') // false
 *
 * ```
 */
export const typeofIssueCode = (key: string): key is IssueCode => isCodeOf(IssueCode, key)

/**
 * @description Check and freeze a set of custom issue codes. Every code must be `scope.code[.sub]` with a scope of
 * 10 or more (scopes 0–9 are reserved for the library), and no code may appear twice in the set; otherwise a
 * `RangeError` is thrown. Codes of separate sets are not compared with each other.
 *
 * @example
 *
 * ```ts
 * import { defineIssueCodes, ObjectValues } from '@ts-foundation/core'
 *
 * export const AppIssueCode = {
 *   PaymentDeclined: '10.1',
 *   CardExpired: '10.1.1',
 * } as const
 *
 * defineIssueCodes(AppIssueCode)
 *
 * export type AppIssueCode = ObjectValues<typeof AppIssueCode>
 *
 * ```
 */
export const defineIssueCodes = <const T extends Enum<IssueReasonCode>>(codes: T): Readonly<T> => {
  const keys = new Map<string, string>()

  for (const [key, code] of Object.entries(codes)) {
    if (!CODE_FORMAT.test(code)) {
      throw new RangeError(`Issue code ${ key } = '${ code }' is not in the 'scope.code[.sub]' format`)
    }

    const [scope] = issueReasonDecode(code)

    if (scope <= RESERVED_SCOPE_MAX) {
      throw new RangeError(`Issue code ${ key } = '${ code }' uses scope ${ scope }; scopes 0–${ RESERVED_SCOPE_MAX } are reserved, start custom scopes at ${ RESERVED_SCOPE_MAX + 1 }`)
    }

    const duplicate = keys.get(code)

    if (duplicate !== undefined) {
      throw new RangeError(`Issue codes ${ duplicate } and ${ key } share the code '${ code }'`)
    }

    keys.set(code, key)
  }

  return Object.freeze(codes)
}
