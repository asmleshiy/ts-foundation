import { installMetadata } from './lib/metadata'

installMetadata()

export type { FieldAliasRule, FieldAliases } from './lib/alias'
export { FieldAlias } from './lib/alias'
export { Field } from './lib/fields'
export type {
  AliasedArgs,
  AliasedClass,
  AliasedEncodeArgs,
  AliasedRecord,
  ClassArgs,
  ClassOfArgs,
  EncodeArgs,
  EncodeOptions,
  FieldsOf,
  KeysArgs,
  MergeArgs,
  MappedClass,
  Merged,
  OpenApiArgs,
  OpenApiComponents,
  ParseArgs,
  ParseOrThrowArgs,
  SchemaSerializer,
  SourceArgs,
} from './lib/schema'
export { Schema } from './lib/schema'
export { SECRET_MASK } from './lib/spec'
export type * from './lib/types'
