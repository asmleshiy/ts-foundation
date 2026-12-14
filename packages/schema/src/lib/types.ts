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
 * `kind` (`Field.Int`), its options, for a `Field.Object` field the class it holds as `of`, for a `Field.OneOf` field
 * its classes by the values of its `by` key as `variants`, the JSON Schema of its values with nested classes inlined as
 * `json`, and the `serializer` that checks a value (`decode`) and turns it into plain JSON (`encode`).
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
  variants?: Readonly<Record<string, SchemaClass<unknown>>>
}

/**
 * @description A class a schema is declared on; its constructor is never called by `Schema.parse`.
 */
export type SchemaClass<T> = abstract new (...args: any[]) => T

/**
 * @description The input object a field belongs to, as given, keyed by input keys.
 */
export type SchemaInput = Readonly<Record<string, unknown>>

/**
 * @description The input `when` and `check` read: each field of the class `This` under its property name, with the
 * value as given, not checked yet; a key the class does not declare is left out. Any key for a field with no class
 * (one given as `of`).
 */
export type FieldInput<This = unknown> = unknown extends This
  ? SchemaInput
  : { readonly [K in keyof This as This[K] extends (...args: never[]) => unknown ? never : K]?: unknown }

/**
 * @description The instance `verify` reads: the class `This` parsed, every field checked. `any` for a field declared
 * outside a class, whose class is not inferred: a decorator typed for every class must take a rule typed for one.
 */
export type FieldInstance<This = unknown> = unknown extends This ? any : Readonly<This>

/**
 * @description One problem with an input, as `ValidationFailure` lists it: `path` is the field it is about, by the
 * input keys its sender wrote (`address.city`, `ids[2]`, empty for the input itself), `code` its kind (`required`,
 * `invalid_type`, `too_small`, `too_big`, `invalid_format`, `not_multiple_of`, `invalid_value`, `not_unique`,
 * `unrecognized_keys`, `custom`).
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
 * @description The options every field takes; hover one for what it does.
 */
export type FieldOptions<T, This = unknown> = {

  /** @description Runs on the validated value; its result is the field's value. */
  after?: (value: T) => T

  /**
   * @description The input key to read, `encode` to write and issues to name the field by, or a `FieldAlias` rule
   * deriving it from the property name; the property name when left out.
   */
  alias?: string | FieldAlias

  /** @description Runs on the value as given, before it is checked. */
  before?: (value: unknown) => unknown

  /**
   * @description An extra rule on the validated value and the input, by property name: `false` or a message fails
   * the field.
   */
  check?: (value: T, input: FieldInput<This>) => boolean | string

  /** @description `false` keeps a string from being converted into the field's type (`'42'` into `42`). */
  coerce?: boolean

  /**
   * @description Stands for a missing key, a function called each time; the field is then not required and is
   * documented with it.
   */
  default?: T | (() => T)

  /** @description Documented as deprecated; still read and written. */
  deprecated?: boolean

  /** @description Documented as the field's description in JSON Schema, OpenAPI and config docs. */
  description?: string

  /** @description Documented as the field's example; left out for a `secret` field. */
  example?: T

  /** @description Replaces an invalid value instead of failing, a function called each time. */
  fallback?: T | (() => T)

  /**
   * @description Left out of JSON Schema and OpenAPI (parameters included), and of `Schema.encode` with
   * `omit_hidden`; still parsed, and encoded otherwise.
   */
  hidden?: boolean

  /** @description Replaces the message of every issue the field finds. */
  message?: string

  /** @description Accepts `null` besides the field's type. */
  nullable?: boolean

  /** @description A missing key leaves the field `undefined` instead of failing. */
  optional?: boolean

  /**
   * @description Documented `writeOnly`, without its example and default, and in config docs as its `example`, else
   * `<secret>`; written as `SECRET_MASK` (`********`) by `Schema.encode` with `mask_secrets`; still parsed, and
   * encoded otherwise.
   */
  secret?: boolean

  /**
   * @description A rule run once every field of the class passed, on the field's parsed value and the parsed instance:
   * `false` or a message fails the field. Not run for a field left out or `null`; a field given as another's `of`
   * takes none.
   */
  verify?: (value: T, instance: FieldInstance<This>) => boolean | string

  /**
   * @description Reads the field only when it returns `true` for the input, by property name; otherwise it is skipped
   * and left out.
   */
  when?: (input: FieldInput<This>) => boolean
}

export type StringOptions<This = unknown> = Combine<
  & FieldOptions<string, This>
  & {

    /** @description Converts the value to lower or upper case after trimming. */
    case?: 'lower' | 'upper'

    /** @description The longest length allowed. */
    max?: number

    /** @description The shortest length allowed. */
    min?: number

    /**
     * @description A pattern the value must match, without the flags `i`, `m` or `s`, which JSON Schema cannot
     * write: such a pattern throws `TypeFailure`.
     */
    pattern?: RegExp

    /** @description Removes whitespace at both ends before the other checks. */
    trim?: boolean
  }
>

export type UrlOptions<This = unknown> = Combine<
  & StringOptions<This>
  & {

    /**
     * @description The protocols a URL may have, each written as `scheme:`; any other throws `TypeFailure`.
     *
     * @default ['http:', 'https:']
     */
    protocols?: readonly string[]
  }
>

export type NumberOptions<This = unknown> = Combine<
  & FieldOptions<number, This>
  & {

    /** @description The largest value allowed. */
    max?: number

    /** @description The smallest value allowed. */
    min?: number

    /** @description A number the value must be a multiple of. */
    multiple_of?: number
  }
>

export type FloatOptions<This = unknown> = Combine<
  & NumberOptions<This>
  & {

    /** @description Rounds the validated value to this many decimal places. */
    round?: number
  }
>

export type DateOptions<This = unknown> = Combine<
  & FieldOptions<Date, This>
  & {

    /** @description The latest date allowed. */
    max?: Date

    /** @description The earliest date allowed. */
    min?: Date
  }
>

/**
 * @description A field decorator in both forms: legacy `(prototype, key)` and standard `(undefined, context)`, the
 * standard one accepting only fields of type `T`, `null` or `undefined`. `This` is the class of the field decorated,
 * inferred in both forms, which types the input of `when` and `check`; `This & object` keeps the standard form from
 * inferring `undefined` from the legacy one. `'~type'` only carries `T` for the fields that take this one as `of`.
 */
export interface FieldDecorator<T, This = unknown> {
  (target: This & object, key: string | symbol): void
  <V extends T | null | undefined>(value: undefined, context: ClassFieldDecoratorContext<This, V>): void
  readonly '~type'?: T
}

/**
 * @description What a field holding others takes as `of`: a field (`Field.Int()`), a class, or an arrow function
 * returning a class (`() => Tree`), called on first use.
 */
export type FieldSource = FieldDecorator<any, any> | SchemaClass<object> | (() => SchemaClass<object>)

/**
 * @description The type of the values a `FieldSource` gives. A lazy reference is matched before a field: a function
 * without parameters is assignable to a decorator's type.
 */
export type FieldValue<O> = O extends SchemaClass<infer T>
  ? T
  : O extends () => SchemaClass<infer T>
    ? T
    : O extends FieldDecorator<infer T, any>
      ? T
      : never

/**
 * @description `Schema.Check` args: `check` reads the parsed instance once every field passed, `false` or a message
 * failing it; the issue is at the input key `path`, or at the class itself when left out.
 */
export type SchemaCheckArgs<T> = {

  /** @description The rule on the parsed instance: `false` or a message fails it. */
  check: (instance: Readonly<T>) => boolean | string

  /** @description The input key the issue is reported at; the class itself when left out. */
  path?: string
}

/**
 * @description A class decorator in both forms: legacy `(Class)` and standard `(Class, context)`, `T` inferred from
 * the class decorated.
 */
export interface ClassRuleDecorator<T> {
  (target: SchemaClass<T>, context?: ClassDecoratorContext): void
}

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

export type EnumOptions<E extends EnumSource, This = unknown> = Combine<
  & FieldOptions<EnumValue<E>, This>
  & {

    /** @description The values allowed: an enum object's values, or a list. */
    of: E
  }
>

export type ObjectOptions<T, This = unknown> = Combine<
  & FieldOptions<T, This>
  & {

    /**
     * @description The class the value is checked as, nested; or an arrow function returning it, called on first use,
     * for a class that refers to itself or to one declared below it.
     */
    of: SchemaClass<T> | (() => SchemaClass<T>)
  }
>

/**
 * @description What `Field.OneOf` takes as `of`: each value of its `by` key mapped to a class, or to an arrow function
 * returning one.
 */
export type OneOfSource = Readonly<Record<string, SchemaClass<object> | (() => SchemaClass<object>)>>

/**
 * @description The value of a `Field.OneOf` field: an instance of one of its classes.
 */
export type OneOfValue<M extends OneOfSource> = { [K in keyof M]: FieldValue<M[K]> }[keyof M]

export type OneOfOptions<M extends OneOfSource, This = unknown> = Combine<
  & FieldOptions<OneOfValue<M>, This>
  & {

    /**
     * @description The input key whose value picks the class; every class of `of` declares a field read under it.
     */
    by: string

    /**
     * @description Each value of `by` mapped to the class the value is checked as, or to an arrow function returning
     * it, called on first use.
     */
    of: M
  }
>

export type ArrayOptions<O extends FieldSource, This = unknown> = Combine<
  & FieldOptions<FieldValue<O>[], This>
  & {

    /** @description The most items allowed. */
    max?: number

    /** @description The fewest items allowed. */
    min?: number

    /** @description What each item is: a field (`Field.Int()`) or a class. */
    of: O

    /** @description Fails on two equal items, objects and dates compared by their JSON. */
    unique?: boolean
  }
>

export type RecordOptions<O extends FieldSource, K extends string, This = unknown> = Combine<
  & FieldOptions<Record<K, FieldValue<O>>, This>
  & {

    /** @description A field every key is checked by (`Field.Uuid()`). */
    key?: FieldDecorator<K, any>

    /** @description The most keys allowed. */
    max?: number

    /** @description The fewest keys allowed. */
    min?: number

    /** @description What each value is: a field or a class. */
    of: O
  }
>

export type JsonOptions<O extends FieldSource, This = unknown> = Combine<
  & FieldOptions<FieldValue<O>, This>
  & {

    /** @description What the parsed JSON is checked as: a field or a class. */
    of: O
  }
>

/**
 * @description `Field.Schema` options: `json_schema` documents the field when its library exports no JSON Schema.
 */
export type SchemaFieldOptions<S extends StandardSchema, This = unknown> = Combine<
  & FieldOptions<StandardOutput<S>, This>
  & {

    /**
     * @description Documents the field when its library exports no JSON Schema: any JSON Schema object, such as the
     * one a converter of that library gives (`toJsonSchema` of `@valibot/to-json-schema`). Copied as given, its
     * `$schema` left out, the document declaring draft 2020-12 once at its root.
     */
    json_schema?: object

    /**
     * @description Documents the field's JSON Schema as a definition under this name, made of letters, digits, `_`,
     * `.` and `-`: under `$defs` in `Schema.json`, under `components.schemas` in `Schema.openapi`, the field referring
     * to it by `$ref`; `Schema.describe` writes it in place. Its references to its own root become references to the
     * definition, and each of its `$defs` a definition of its own, `<name>.<key>`. Required for a schema that refers to
     * itself (a `$ref` starting with `#`); without it the schema is written in the field's place.
     */
    name?: string

    /** @description A schema of any Standard Schema library (zod, valibot, arktype). */
    schema: S
  }
>
