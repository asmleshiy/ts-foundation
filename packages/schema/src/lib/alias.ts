import { TypeFailure } from '@ts-foundation/core/exceptions'
import { ObjectValues } from '@ts-foundation/core/types'
import {
  toCamelCase,
  toKebabCase,
  toSnakeCase,
} from '@ts-foundation/core/utils'

/**
 * @description A case rule of `FieldAlias`: a symbol whose type carries the rule's name `N`, so types reading it, such
 * as `Schema.encode`'s, stay nameable outside the package.
 */
export type FieldAliasRule<N extends string> = symbol & {
  readonly field_alias: N
}

export type FieldAliases = {

  /** @description Names a field in camel case: `user_id` → `userId`. */
  readonly CamelCase: FieldAliasRule<'camelCase'>

  /** @description Names a field in kebab case: `request_id` → `request-id`. */
  readonly KebabCase: FieldAliasRule<'kebab-case'>

  /** @description Names a field in snake case: `userId` → `user_id`. */
  readonly SnakeCase: FieldAliasRule<'snake_case'>

  /** @description Names a field in upper snake case, as environment variables are: `dbHost` → `DB_HOST`. */
  readonly UpperSnakeCase: FieldAliasRule<'UPPER_SNAKE_CASE'>
}

/**
 * @description Case rules a field takes as its `alias`, each resolved from the field's property name when the field is
 * decorated: `CamelCase` (`user_id` → `userId`), `KebabCase` (`request_id` → `request-id`), `SnakeCase` (`userId` →
 * `user_id`) and `UpperSnakeCase` (`dbHost` → `DB_HOST`). Every reader of the class then sees the resolved name.
 *
 * @example
 *
 * ```ts
 * import { Field, FieldAlias } from '@ts-foundation/schema'
 *
 * class User {
 *
 *   @Field.String({ alias: FieldAlias.CamelCase })
 *   user_id: string
 *
 * }
 *
 * Schema.parse({ of: User, value: { userId: 'u1' } }) // User { user_id: 'u1' }
 *
 * ```
 */
export const FieldAlias: FieldAliases = Object.freeze({
  CamelCase: Symbol.for('@ts-foundation/schema/alias/camel-case') as FieldAliasRule<'camelCase'>,
  KebabCase: Symbol.for('@ts-foundation/schema/alias/kebab-case') as FieldAliasRule<'kebab-case'>,
  SnakeCase: Symbol.for('@ts-foundation/schema/alias/snake-case') as FieldAliasRule<'snake_case'>,
  UpperSnakeCase: Symbol.for('@ts-foundation/schema/alias/upper-snake-case') as FieldAliasRule<'UPPER_SNAKE_CASE'>,
})

export type FieldAlias = ObjectValues<FieldAliases>

type AliasArgs = {
  alias: symbol
  decorator: string
  key: string
}

const RULES: ReadonlyMap<symbol, (key: string) => string> = new Map<symbol, (key: string) => string>([
  [FieldAlias.CamelCase, toCamelCase],
  [FieldAlias.KebabCase, toKebabCase],
  [FieldAlias.SnakeCase, toSnakeCase],
  [FieldAlias.UpperSnakeCase, key => toSnakeCase(key).toUpperCase()],
])

/**
 * @description The `alias` a `FieldAlias` rule makes of the property name `key`; a symbol that is no rule throws
 * `TypeFailure`.
 */
export const aliasOf = ({ alias, decorator, key }: AliasArgs): string => {
  const rule = RULES.get(alias)

  if (!rule) throw new TypeFailure({ message: `${ decorator } takes a string or a FieldAlias as alias` })

  return rule(key)
}
