import { CamelCase, KebabCase, SnakeCase } from '../../types'

const AFTER_LOWER = /([\p{Ll}0-9])(?=\p{Lu})/gu

const BEFORE_LAST_UPPER = /(\p{Lu})(?=\p{Lu}\p{Ll})/gu

const SEPARATOR = /(?<=[\p{Lu}\p{Ll}0-9])_([\p{Lu}\p{Ll}0-9])/gu

/**
 * @description `value` in snake_case: `_` before an upper-case letter that follows a lower-case letter or a digit, and
 * before the last letter of an upper-case run followed by a lower-case one, then everything lower-cased. Typed by
 * `SnakeCase`. A round trip through `toCamelCase` is no identity: `userID` → `user_id` → `userId`.
 *
 * @example
 *
 * ```ts
 * import { toSnakeCase } from '@ts-foundation/core'
 *
 * toSnakeCase('userId') // 'user_id'
 * toSnakeCase('HTTPServer') // 'http_server'
 * toSnakeCase('version2Beta') // 'version2_beta'
 * toSnakeCase('DB_HOST') // 'db_host'
 *
 * ```
 */
export const toSnakeCase = <T extends string>(value: T): SnakeCase<T> => value
  .replace(AFTER_LOWER, '$1_')
  .replace(BEFORE_LAST_UPPER, '$1_')
  .toLowerCase() as SnakeCase<T>

/**
 * @description `value` in kebab-case: `toSnakeCase(value)` with every `_` turned into `-`. Typed by `KebabCase`.
 *
 * @example
 *
 * ```ts
 * import { toKebabCase } from '@ts-foundation/core'
 *
 * toKebabCase('requestId') // 'request-id'
 * toKebabCase('user_id') // 'user-id'
 *
 * ```
 */
export const toKebabCase = <T extends string>(value: T): KebabCase<T> => toSnakeCase(value).replace(/_/g, '-') as KebabCase<T>

/**
 * @description `value` in camelCase: each `_` between two letters or digits dropped and the character after it
 * upper-cased; a leading, trailing or doubled `_` and every other character kept, so a camelCase `value` comes back as
 * is and an upper-case one keeps its case (`toCamelCase(toSnakeCase('DB_HOST'))` is `'dbHost'`). Typed by `CamelCase`.
 *
 * @example
 *
 * ```ts
 * import { toCamelCase } from '@ts-foundation/core'
 *
 * toCamelCase('user_id') // 'userId'
 * toCamelCase('v2_api') // 'v2Api'
 * toCamelCase('_id') // '_id'
 *
 * ```
 */
export const toCamelCase = <T extends string>(value: T): CamelCase<T> => value
  .replace(SEPARATOR, (_separator, next: string) => next.toUpperCase()) as CamelCase<T>
