import { Schema } from '@ts-foundation/schema'

const known = new WeakMap<object, boolean>()

/**
 * @description `of` is a class with `Field` decorators; the answer is kept per class.
 */
export const isSchemaClass = (of: unknown): of is new () => unknown => {
  if (typeof of !== 'function') return false

  const cached = known.get(of)

  if (cached !== undefined) return cached

  const is_schema = Schema
    .describe({ of: of as new () => unknown })
    .length > 0

  known.set(of, is_schema)

  return is_schema
}
