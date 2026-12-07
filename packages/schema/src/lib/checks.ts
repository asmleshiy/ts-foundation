import { TypeFailure } from '@ts-foundation/core/exceptions'

import { Checked } from './spec'
import {
  DateOptions,
  NumberOptions,
  SchemaIssue,
  StringOptions,
} from './types'

/**
 * @description zod's email pattern: dotted local parts of letters, digits and `_ ' + -`, a domain of labels and a
 * top-level domain of two letters or more.
 */
export const EMAIL: RegExp = /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/

/**
 * @description A UUID of versions 1 to 8 with the RFC 9562 variant, or the nil or max UUID, in any letter case.
 */
export const UUID: RegExp = /^(?:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/

export const URL_PROTOCOLS: readonly string[] = Object.freeze(['http:', 'https:'])

const PROTOCOL = /^[a-z][a-z0-9+.-]*:$/i

const UNWRITABLE_FLAGS = /[ims]/

/**
 * @description How a value is named in an issue, as zod names it; an invalid `Date` is `Invalid Date`.
 */
export const receivedOf = (value: unknown): string => {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? 'Invalid Date' : 'Date'
  if (typeof value === 'number' && !Number.isFinite(value)) return String(value)

  return typeof value
}

const one = (code: string, message: string, path: string): SchemaIssue => ({
  code,
  message,
  path,
})

const typeIssue = (expected: string, value: unknown, path: string): Checked => ({
  issues: [one('invalid_type', `Invalid input: expected ${ expected }, received ${ receivedOf(value) }`, path)],
})

const settled = (issues: SchemaIssue[], value: unknown): Checked => issues.length ? { issues } : { value }

/**
 * @description The decimal places of a finite number, those of its exponent included (`1e-7` has 7).
 */
const decimalsOf = (value: number): number => {
  const [digits = '', exponent = '0'] = String(value).split('e')
  const decimals = (digits.split('.')[1] ?? '').length - Number(exponent)

  return Math.max(decimals, 0)
}

/**
 * @description Whether `value` is a multiple of `step`, compared on integers scaled by their decimals, so `0.3` is a
 * multiple of `0.1`.
 */
const isMultipleOf = (value: number, step: number): boolean => {
  const scale = 10 ** Math.max(decimalsOf(value), decimalsOf(step))

  return Math.round(value * scale) % Math.round(step * scale) === 0
}

/**
 * @description Throws `TypeFailure` for a pattern whose flags JSON Schema cannot write (`i`, `m`, `s`), so a document
 * never states another rule than the check.
 */
export const checkPattern = (decorator: string, pattern: RegExp | undefined): void => {
  if (pattern !== undefined && UNWRITABLE_FLAGS.test(pattern.flags)) {
    throw new TypeFailure({ message: `${ decorator } takes a pattern without the flags i, m or s` })
  }
}

/**
 * @description The protocols `Field.Url` allows, lower-cased; throws `TypeFailure` for an empty list or a protocol not
 * written as `scheme:`.
 */
export const protocolsOf = (protocols: readonly string[] = URL_PROTOCOLS): readonly string[] => {
  if (!Array.isArray(protocols) || !protocols.length || !protocols.every(protocol => PROTOCOL.test(protocol))) {
    throw new TypeFailure({ message: 'Field.Url takes protocols as a non-empty list of schemes, such as \'https:\'' })
  }

  return Object.freeze(protocols.map(protocol => protocol.toLowerCase()))
}

/**
 * @description The JSON Schema pattern of `protocols`, each letter in either case, as the URL parser reads a scheme.
 */
export const protocolsPattern = (protocols: readonly string[]): string => {
  const schemes = protocols.map(protocol => [...protocol.slice(0, -1)]
    .map(char => (/[a-z]/).test(char) ? `[${ char.toUpperCase() }${ char }]` : char.replace(/[+.]/, '\\$&'))
    .join(''))

  return `^(?:${ schemes.join('|') }):`
}

/**
 * @description A string with `trim` and `case` applied, then checked against `min`, `max` and `pattern`, every
 * failing rule giving its issue.
 */
export const checkString = (
  { case: letters, max, min, pattern, trim }: StringOptions,
  value: unknown,
  path: string,
): Checked => {
  if (typeof value !== 'string') return typeIssue('string', value, path)

  let text = trim ? value.trim() : value

  if (letters === 'lower') text = text.toLowerCase()
  if (letters === 'upper') text = text.toUpperCase()

  const issues: SchemaIssue[] = []

  if (min !== undefined && text.length < min) {
    issues.push(one('too_small', `Too small: expected string to have >=${ min } characters`, path))
  }

  if (max !== undefined && text.length > max) {
    issues.push(one('too_big', `Too big: expected string to have <=${ max } characters`, path))
  }

  if (pattern !== undefined) {
    pattern.lastIndex = 0

    if (!pattern.test(text)) issues.push(one('invalid_format', `Invalid string: must match pattern ${ pattern }`, path))
  }

  return settled(issues, text)
}

/**
 * @description A string checked as `checkString` does, then, once it passes, against `matches`.
 */
export const checkFormat = (
  options: StringOptions,
  matches: (text: string) => string | undefined,
  message: string,
  value: unknown,
  path: string,
): Checked => {
  const checked = checkString(options, value, path)

  if ('issues' in checked) return checked

  const formatted = matches(checked.value as string)

  return formatted === undefined ? { issues: [one('invalid_format', message, path)] } : { value: formatted }
}

/**
 * @description A finite number, an integer within the safe range with `int`, checked against `min`, `max` and
 * `multiple_of`, every failing rule giving its issue.
 */
export const checkNumber = (
  { int = false, max, min, multiple_of }: NumberOptions & { int?: boolean },
  value: unknown,
  path: string,
): Checked => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return typeIssue('number', value, path)
  if (int && !Number.isInteger(value)) return typeIssue('int', value, path)

  const issues: SchemaIssue[] = []

  if (int && value > Number.MAX_SAFE_INTEGER) {
    issues.push(one('too_big', `Too big: expected int to be <=${ Number.MAX_SAFE_INTEGER }`, path))
  }

  if (int && value < Number.MIN_SAFE_INTEGER) {
    issues.push(one('too_small', `Too small: expected int to be >=${ Number.MIN_SAFE_INTEGER }`, path))
  }

  if (min !== undefined && value < min) {
    issues.push(one('too_small', `Too small: expected number to be >=${ min }`, path))
  }

  if (max !== undefined && value > max) {
    issues.push(one('too_big', `Too big: expected number to be <=${ max }`, path))
  }

  if (multiple_of !== undefined && !isMultipleOf(value, multiple_of)) {
    issues.push(one('not_multiple_of', `Invalid number: must be a multiple of ${ multiple_of }`, path))
  }

  return settled(issues, value)
}

/**
 * @description A valid `Date`, checked against `min` and `max`, a bound written as ISO 8601.
 */
export const checkDate = ({ max, min }: DateOptions, value: unknown, path: string): Checked => {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return typeIssue('date', value, path)

  const issues: SchemaIssue[] = []

  if (min !== undefined && value < min) {
    issues.push(one('too_small', `Too small: expected date to be >=${ min.toISOString() }`, path))
  }

  if (max !== undefined && value > max) {
    issues.push(one('too_big', `Too big: expected date to be <=${ max.toISOString() }`, path))
  }

  return settled(issues, value)
}

export const checkBoolean = (value: unknown, path: string): Checked => typeof value === 'boolean'
  ? { value }
  : typeIssue('boolean', value, path)

/**
 * @description `text` when it is an address `EMAIL` accepts.
 */
export const emailOf = (text: string): string | undefined => EMAIL.test(text) ? text : undefined

/**
 * @description `text` when it is a UUID `UUID` accepts.
 */
export const uuidOf = (text: string): string | undefined => UUID.test(text) ? text : undefined

/**
 * @description The trimmed `text` when it parses as a URL whose protocol is in `protocols`.
 */
export const urlOf = (protocols: readonly string[]): (text: string) => string | undefined => text => {
  const trimmed = text.trim()

  return URL.canParse(trimmed) && protocols.includes(new URL(trimmed).protocol) ? trimmed : undefined
}
