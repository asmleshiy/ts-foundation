import { ValidationIssue } from '@ts-foundation/core/exceptions'
import { Combine } from '@ts-foundation/core/types'

import { FieldAlias } from './alias'

/**
 * @description A JSON Schema (draft 2020-12), as `Schema.json` and `Schema.openapi` give it.
 */
export type JsonSchema = {
  [key: string]: unknown
}

/**
 * @description A field of a class as `Schema.describe` gives it: its property `key`, the decorator declaring it as
 * `kind` (`Field.Int`), its options, for a `Field.Object` field the class it holds as `of`, the JSON Schema of its
 * values with nested classes inlined as `json`, and the `serializer` that checks a value (`decode`) and turns it into
 * plain JSON (`encode`).
 */
export type FieldInfo = {
  json: JsonSchema
  key: string
  kind: string
  of?: SchemaClass<unknown>
  options: FieldOptions<unknown>
  serializer: {
    decode: (value: unknown) => unknown
    encode: (value: unknown) => unknown
  }
}

/**
 * @description A class a schema is declared on; its constructor is never called by `Schema.parse`.
 */
export type SchemaClass<T> = abstract new (...args: any[]) => T

/**
 * @description The input object a field belongs to, as given.
 */
export type SchemaInput = Readonly<Record<string, unknown>>

/**
 * @description One problem with an input, as `ValidationFailure` lists it: `path` is the field it is about
 * (`address.city`, `ids[2]`, empty for the input itself), `code` its kind (`required`, `invalid_type`, `too_small`,
 * `too_big`, `invalid_format`, `not_multiple_of`, `invalid_value`, `not_unique`, `unrecognized_keys`, `custom`).
 */
export type SchemaIssue = ValidationIssue

export type SchemaResult<T> =
  | {
    issues: SchemaIssue[]
    success: false
  }
  | {
    success: true
    value: T
  }

/**
 * @description The options every field takes. `when` skips the field and leaves it out when false; `default` stands
 * for a missing key; `before` runs on the value as given, `after` on the validated one; `check` adds a rule, a string
 * being its message; `fallback` replaces an invalid value instead of failing; `alias` is the input key to read, or a
 * `FieldAlias` rule deriving it from the property name;
 * `coerce: false` keeps strings from being converted into the field's type; `secret` marks a value never to show:
 * documented `writeOnly`, without its example and default.
 */
export type FieldOptions<T> = {
  after?: (value: T) => T
  alias?: string | FieldAlias
  before?: (value: unknown) => unknown
  check?: (value: T, input: SchemaInput) => boolean | string
  coerce?: boolean
  default?: T | (() => T)
  deprecated?: boolean
  description?: string
  example?: T
  fallback?: T | (() => T)
  hidden?: boolean
  message?: string
  nullable?: boolean
  optional?: boolean
  secret?: boolean
  when?: (input: SchemaInput) => boolean
}

export type StringOptions = Combine<
  & FieldOptions<string>
  & {
    case?: 'lower' | 'upper'
    max?: number
    min?: number
    pattern?: RegExp
    trim?: boolean
  }
>

export type NumberOptions = Combine<
  & FieldOptions<number>
  & {
    max?: number
    min?: number
    multiple_of?: number
  }
>

export type FloatOptions = Combine<
  & NumberOptions
  & { round?: number }
>

export type DateOptions = Combine<
  & FieldOptions<Date>
  & {
    max?: Date
    min?: Date
  }
>

/**
 * @description A field decorator in both forms: legacy `(prototype, key)` and standard `(undefined, context)`, the
 * standard one accepting only fields of type `T`, `null` or `undefined`. `'~type'` only carries `T` for the fields
 * that take this one as `of`.
 */
export interface FieldDecorator<T> {
  (target: object, key: string | symbol): void
  <This, V extends T | null | undefined>(value: undefined, context: ClassFieldDecoratorContext<This, V>): void
  readonly '~type'?: T
}

/**
 * @description What a field holding others takes as `of`: a field (`Field.Int()`) or a class.
 */
export type FieldSource = FieldDecorator<any> | SchemaClass<object>

/**
 * @description The type of the values a `FieldSource` gives.
 */
export type FieldValue<O> = O extends SchemaClass<infer T>
  ? T
  : O extends FieldDecorator<infer T>
    ? T
    : never

export type StandardIssue = {
  readonly code?: string
  readonly message: string
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> | undefined
}

export type StandardResult<T> =
  | {
    readonly issues: readonly StandardIssue[]
  }
  | {
    readonly issues?: undefined
    readonly value: T
  }

/**
 * @description The options of a Standard JSON Schema call: the JSON Schema dialect to give (`draft-2020-12`).
 */
export type JsonSchemaOptions = {
  target: string
}

/**
 * @description A schema of any library implementing Standard Schema (zod, valibot, arktype), its output being `T`;
 * `jsonSchema` is the Standard JSON Schema extension, which some libraries give.
 */
export type StandardSchema<T = unknown> = {
  readonly '~standard': {
    readonly jsonSchema?: {
      readonly input: (options: JsonSchemaOptions) => JsonSchema
      readonly output: (options: JsonSchemaOptions) => JsonSchema
    }
    readonly types?: {
      readonly input: unknown
      readonly output: T
    } | undefined
    readonly validate: (value: unknown) => Promise<StandardResult<T>> | StandardResult<T>
    readonly vendor: string
    readonly version: 1
  }
}

export type StandardOutput<S> = S extends StandardSchema<infer T> ? T : never

export type EnumSource = Readonly<Record<string, number | string>> | readonly (number | string)[]

export type EnumValue<E> = E extends readonly (infer V)[] ? V : E[keyof E]

export type EnumOptions<E extends EnumSource> = Combine<
  & FieldOptions<EnumValue<E>>
  & { of: E }
>

export type ObjectOptions<T> = Combine<
  & FieldOptions<T>
  & { of: SchemaClass<T> }
>

export type ArrayOptions<O extends FieldSource> = Combine<
  & FieldOptions<FieldValue<O>[]>
  & {
    max?: number
    min?: number
    of: O
    unique?: boolean
  }
>

export type RecordOptions<O extends FieldSource, K extends string> = Combine<
  & FieldOptions<Record<K, FieldValue<O>>>
  & {
    key?: FieldDecorator<K>
    max?: number
    min?: number
    of: O
  }
>

export type JsonOptions<O extends FieldSource> = Combine<
  & FieldOptions<FieldValue<O>>
  & { of: O }
>

/**
 * @description `Field.Schema` options: `json_schema` documents the field when its library exports no JSON Schema.
 */
export type SchemaFieldOptions<S extends StandardSchema> = Combine<
  & FieldOptions<StandardOutput<S>>
  & {
    json_schema?: JsonSchema
    schema: S
  }
>
