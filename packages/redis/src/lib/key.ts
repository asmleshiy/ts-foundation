import { TypeFailure } from '@ts-foundation/core/exceptions'
import { StoreKey } from '@ts-foundation/core/stores'

export type StoreKind = 'cache' | 'generation' | 'lock' | 'queue' | 'rate'

const BRACES = /[{}]/

/**
 * @description Throws `TypeFailure` unless `prefix` is a non-empty string without `{` or `}`, so it is never
 * read as a hash tag.
 */
export const checkPrefix = (adapter: string, prefix: unknown): void => {
  if (typeof prefix !== 'string' || prefix === '' || BRACES.test(prefix)) {
    throw new TypeFailure({ message: `${ adapter } takes a non-empty prefix without { or }` })
  }
}

/**
 * @description The Redis key of a store key: `<prefix>{<name>}:<kind>[:<id>]`. The hash tag `{<name>}` puts
 * every key of one name in one cluster slot. A name holding `{` or `}` throws `TypeFailure`.
 */
export const redisKey = (prefix: string, kind: StoreKind, { id, name }: StoreKey): string => {
  if (name === '' || BRACES.test(name)) {
    throw new TypeFailure({ message: `A store key name must be non-empty and without { or }: '${ name }'` })
  }

  const base = `${ prefix }{${ name }}:${ kind }`

  return id === undefined ? base : `${ base }:${ id }`
}
