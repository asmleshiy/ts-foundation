import { installMetadata } from './lib/metadata'

installMetadata()

export type { FieldAliasRule, FieldAliases } from './lib/alias'
export { FieldAlias } from './lib/alias'
export { Field } from './lib/fields'
export type {
  ClassArgs,
  EncodeArgs,
  FieldsOf,
  KeysArgs,
  MergeArgs,
  MappedClass,
  Merged,
  OpenApiArgs,
  OpenApiComponents,
  ParseArgs,
  SchemaSerializer,
  SourceArgs,
} from './lib/schema'
export { Schema } from './lib/schema'
export type * from './lib/types'
