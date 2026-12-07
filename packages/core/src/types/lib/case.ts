type Digit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'

type IsUpper<T extends string> = T extends Lowercase<T> ? false : true

type IsLower<T extends string> = T extends Uppercase<T> ? false : true

type IsLowerOrDigit<T extends string> = T extends Digit ? true : IsLower<T>

type IsWordChar<T extends string> = T extends Digit
  ? true
  : IsUpper<T> extends true ? true : IsLower<T>

type SnakeSeparator<TChar extends string, TPrev extends string, TRest extends string> =
  IsUpper<TChar> extends false
    ? ''
    : IsLowerOrDigit<TPrev> extends true
      ? '_'
      : IsUpper<TPrev> extends false
        ? ''
        : TRest extends `${ infer TNext }${ string }`
          ? IsLower<TNext> extends true ? '_' : ''
          : ''

type SnakeCaseOf<T extends string, TPrev extends string, TAcc extends string> =
  T extends `${ infer TChar }${ infer TRest }`
    ? SnakeCaseOf<TRest, TChar, `${ TAcc }${ SnakeSeparator<TChar, TPrev, TRest> }${ Lowercase<TChar> }`>
    : TAcc

type KebabCaseOf<T extends string, TAcc extends string> =
  T extends `${ infer THead }_${ infer TRest }`
    ? KebabCaseOf<TRest, `${ TAcc }${ THead }-`>
    : `${ TAcc }${ T }`

type CamelCaseOf<T extends string, TPrev extends string, TAcc extends string> =
  T extends `_${ infer TNext }${ infer TRest }`
    ? [IsWordChar<TPrev>, IsWordChar<TNext>] extends [true, true]
      ? CamelCaseOf<TRest, TNext, `${ TAcc }${ Uppercase<TNext> }`>
      : CamelCaseOf<`${ TNext }${ TRest }`, '_', `${ TAcc }_`>
    : T extends `${ infer TChar }${ infer TRest }`
      ? CamelCaseOf<TRest, TChar, `${ TAcc }${ TChar }`>
      : TAcc

/**
 * @description `T` in snake_case, as `toSnakeCase` makes it: `_` before an upper-case letter that follows a lower-case
 * letter or a digit, and before the last letter of an upper-case run followed by a lower-case one, then everything
 * lower-cased. `string` stays `string`; a literal computes up to about 1,000 characters.
 *
 * @example
 *
 * ```ts
 * import { SnakeCase } from '@ts-foundation/core'
 *
 * type Key = SnakeCase<'userId'> // 'user_id'
 * type Server = SnakeCase<'HTTPServer'> // 'http_server'
 *
 * ```
 */
export type SnakeCase<T extends string> = string extends T ? string : SnakeCaseOf<T, '', ''>

/**
 * @description `T` in kebab-case, as `toKebabCase` makes it: `SnakeCase<T>` with every `_` turned into `-`. `string`
 * stays `string`.
 *
 * @example
 *
 * ```ts
 * import { KebabCase } from '@ts-foundation/core'
 *
 * type Header = KebabCase<'requestId'> // 'request-id'
 *
 * ```
 */
export type KebabCase<T extends string> = string extends T ? string : KebabCaseOf<SnakeCaseOf<T, '', ''>, ''>

/**
 * @description `T` in camelCase, as `toCamelCase` makes it: each `_` between two letters or digits dropped and the
 * character after it upper-cased; a leading, trailing or doubled `_` and every other character kept. `string` stays
 * `string`; a literal computes up to about 1,000 characters.
 *
 * @example
 *
 * ```ts
 * import { CamelCase } from '@ts-foundation/core'
 *
 * type Key = CamelCase<'user_id'> // 'userId'
 * type Version = CamelCase<'v2_api'> // 'v2Api'
 *
 * ```
 */
export type CamelCase<T extends string> = string extends T ? string : CamelCaseOf<T, '', ''>
