import { installMetadata } from './lib/metadata'

installMetadata()

export { Field } from './lib/fields'
export type {
  EncodeArgs,
  FieldsOf,
  KeysArgs,
  MappedClass,
  Merged,
  OpenApiComponents,
  ParseArgs,
  SchemaSerializer,
} from './lib/schema'
export { Schema } from './lib/schema'
export type * from './lib/types'
