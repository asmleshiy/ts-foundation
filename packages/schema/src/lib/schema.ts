import { FailureClass } from '@ts-foundation/core/decorators'
import { TypeFailure, ValidationFailure } from '@ts-foundation/core/exceptions'
import {
  CamelCase,
  Combine,
  KebabCase,
  SnakeCase,
} from '@ts-foundation/core/types'

import {
  aliasOf,
  FieldAlias,
  FieldAliases,
} from './alias'
import {
  checkClass,
  checkStandard,
  classJson,
  encodeClass,
  isClass,
  isStandard,
  specOf,
} from './check'
import {
  definitionsOf,
  isDefinitionName,
  mapRefs,
} from './definitions'
import { defineFields, fieldsOf, ruleDecorator } from './registry'
import {
  documentElement,
  elementCheckOf,
  encodeElement,
  isInput,
  put,
  Refs,
  Spec,
} from './spec'
import {
  ClassRuleDecorator,
  FieldInfo,
  FieldSource,
  FieldValue,
  JsonSchema,
  SchemaCheckArgs,
  SchemaClass,
  SchemaResult,
  StandardSchema,
} from './types'

const DIALECT = 'https://json-schema.org/draft/2020-12/schema'
const NOT_IN_NAME = /[^\w.-]/g

/**
 * @description The OpenAPI components `Schema.openapi` gives, to put under `components` of a document.
 */
export type OpenApiComponents = {
  schemas: Record<string, JsonSchema>
}

/**
 * @description What `Schema.serializer` gives, to spread into the `shared` of `Method.Instance` and
 * `Method.HashTable`: `encode` turns a value into plain JSON, `decode` checks and turns it back.
 */
export type SchemaSerializer<T> = {
  decode: (value: unknown) => T
  encode: (value: T) => unknown
}

type Collected = {
  defs: Record<string, JsonSchema>
  refs: Refs
}

/**
 * @description How `Schema.encode` writes the fields `secret` and `hidden` mark, at any depth.
 */
export type EncodeOptions = {

  /**
   * @description Writes every `secret` field as `SECRET_MASK` (`********`).
   *
   * @default false
   */
  mask_secrets?: boolean

  /**
   * @description Leaves every `hidden` field out.
   *
   * @default false
   */
  omit_hidden?: boolean
}

/**
 * @description `value` is an instance of a class with `Field` decorators, or any object when `of` names the class.
 */
export type EncodeArgs<T> = Combine<
  & EncodeOptions
  & {

    /**
     * @description The class with `Field` decorators `value` is written by; `value`'s own class when left out.
     */
    of?: SchemaClass<T>

    /**
     * @description An instance of a class with `Field` decorators, or any object when `of` names the class.
     */
    value: T
  }
>

/**
 * @description A class made by `Schema.Aliased`: the fields of `T`, every one under the alias rule `A`. Its type carries
 * both, `field_alias` and `field_source` existing in the type only, so `Schema.encode` types a class extending it too.
 */
export type AliasedClass<T, A extends FieldAlias> = MappedClass<FieldsOf<T>> & {
  readonly field_alias?: A
  readonly field_source?: T
}

/**
 * @description The args of `Schema.Aliased`: the class, and the `FieldAlias` rule naming all its fields.
 */
export type AliasedArgs<T, A extends FieldAlias> = {

  /**
   * @description The `FieldAlias` rule naming every field.
   */
  alias: A

  /**
   * @description The class whose fields are copied.
   */
  of: SchemaClass<T>
}

/**
 * @description The args of `Schema.encode` for a class made by `Schema.Aliased`: any object holding its fields.
 */
export type AliasedEncodeArgs<T, A extends FieldAlias> = Combine<
  & EncodeOptions
  & {

    /**
     * @description The class made by `Schema.Aliased`.
     */
    of: AliasedClass<T, A>

    /**
     * @description Any object holding the class's fields.
     */
    value: FieldsOf<T>
  }
>

type AliasedKey<K extends string, A extends FieldAlias> = A extends FieldAliases['CamelCase']
  ? CamelCase<K>
  : A extends FieldAliases['KebabCase']
    ? KebabCase<K>
    : A extends FieldAliases['SnakeCase']
      ? SnakeCase<K>
      : Uppercase<SnakeCase<K>>

type EncodedValue<V> = V extends Date
  ? string
  : V extends readonly (infer E)[]
    ? EncodedValue<E>[]
    : V extends object ? unknown : V

/**
 * @description What `Schema.encode` writes for a class made by `Schema.Aliased`: each field of `T` under the key its
 * rule `A` computes, a `Date` as a string, an object value as `unknown`, any other value as declared. A `Field.Json`
 * field is written as text, which its declared type does not show.
 */
export type AliasedRecord<T, A extends FieldAlias> = {
  [K in keyof FieldsOf<T> as K extends string ? AliasedKey<K, A> : never]: EncodedValue<FieldsOf<T>[K]>
}

export type ParseArgs<T> = {

  /**
   * @description The class with `Field` decorators to parse into, or a Standard Schema, validated synchronously.
   */
  of: SchemaClass<T> | StandardSchema<T>

  /**
   * @description Reports the keys the class does not declare, nested classes included, instead of leaving them out.
   *
   * @default false
   */
  strict?: boolean

  /**
   * @description The value to parse.
   */
  value: unknown
}

/**
 * @description `Schema.parse` args: those of `Schema.safeParse`, and the failure class thrown on invalid input.
 */
export type ParseOrThrowArgs<T> = Combine<
  & ParseArgs<T>
  & {

    /**
     * @description The failure class thrown on invalid input, built from the library's failure args: the issues in
     * `args.issues`, the message `<Class> is invalid`, `method` `'parse'` and `sender` `'Schema'`.
     *
     * @default ValidationFailure
     */
    exception?: FailureClass
  }
>

/**
 * @description The data fields of `T`, its methods left out: what a class made by `Schema` holds.
 */
export type FieldsOf<T> = {
  [K in keyof T as T[K] extends (...args: any[]) => unknown ? never : K]: T[K]
}

/**
 * @description A class made by `Schema`, to parse with, extend or nest.
 */
export type MappedClass<T> = new () => T

/**
 * @description The args of a `Schema` call about one class.
 */
export type ClassArgs<T> = {

  /**
   * @description The class with `Field` decorators.
   */
  of: SchemaClass<T>
}

/**
 * @description The args of a `Schema` call about a class or a field.
 */
export type SourceArgs<O extends FieldSource> = {

  /**
   * @description The class with `Field` decorators, or the field's source.
   */
  of: O
}

/**
 * @description The args of `Schema.Merge`.
 */
export type MergeArgs<C extends readonly SchemaClass<object>[]> = {

  /**
   * @description The classes to merge, a later one winning on a field they share.
   */
  of: C
}

/**
 * @description The args of `Schema.openapi`.
 */
export type OpenApiArgs = {

  /**
   * @description JSON Schemas put under the components by name, beside the classes: each one's references to its own
   * root and `$defs` rewritten as a named `Field.Schema`'s are, its `$schema` left out.
   */
  definitions?: Readonly<Record<string, object>>

  /**
   * @description The classes to document; may be empty when `definitions` are given.
   */
  schemas: readonly SchemaClass<unknown>[]
}

/**
 * @description The args of `Schema.classOf`.
 */
export type ClassOfArgs<T> = {

  /**
   * @description A Standard Schema, made by `Schema.standard` or by any library.
   */
  of: StandardSchema<T>
}

/**
 * @description The args of `Schema.Omit` and `Schema.Pick`.
 */
export type KeysArgs<T, K extends keyof FieldsOf<T>> = {

  /**
   * @description The fields `Omit` leaves out, or `Pick` keeps.
   */
  keys: readonly K[]

  /**
   * @description The class whose fields are copied.
   */
  of: SchemaClass<T>
}

export type Merged<C extends readonly SchemaClass<object>[]> = C extends readonly [
  ...infer Rest extends readonly SchemaClass<object>[],
  SchemaClass<infer Last>
]
  ? Combine<
    & Omit<Merged<Rest>, keyof FieldsOf<Last>>
    & FieldsOf<Last>
  >
  : Record<never, never>

type SchemaApi = {

  /**
   * @description A Standard Schema of a class or a field, for `Method.Args` and any library taking one: it validates
   * as `parse` does, its issues keeping their `code`, and gives its JSON Schema as Standard JSON Schema.
   */
  standard: <O extends FieldSource> (args: SourceArgs<O>) => StandardSchema<FieldValue<O>>

  /**
   * @description The class a `Schema.standard` was made from; `undefined` for a field's or another library's schema.
   */
  classOf: <T> (args: ClassOfArgs<T>) => SchemaClass<T> | undefined

  /**
   * @description The fields of a class in order: their key, decorator, options, for an `Object` field its class, for a
   * `OneOf` field its classes as `variants`, the JSON Schema of their values (nested classes inlined) and their
   * serializer.
   */
  describe: (args: ClassArgs<unknown>) => FieldInfo[]

  /**
   * @description A class with copies of the fields of `of`, every one named by the `FieldAlias` rule `alias`,
   * replacing the aliases they had, a nested class keeping its own. `encode` of it is typed: its keys as the rule
   * computes them.
   *
   * @example
   *
   * ```ts
   * class UserRecord extends Schema.Aliased({ alias: FieldAlias.CamelCase, of: User }) {}
   * ```
   */
  Aliased: <T, A extends FieldAlias> (args: AliasedArgs<T, A>) => AliasedClass<T, A>

  /**
   * @description A class decorator for a rule on the parsed instance, run once every field passed, after the fields'
   * `verify`, in the order written, a subclass running its parents' first; `false` or a message is an issue at `path`,
   * or at the class itself. Not copied into classes made from the class. For example `@Schema.Check({ check: ({ email,
   * phone }) => Boolean(email ?? phone) || 'An email or a phone is required' }) class Contact { … }`.
   */
  Check: <T> (args: SchemaCheckArgs<T>) => ClassRuleDecorator<T>

  /**
   * @description An instance as plain JSON, ready to send or store: a `Date` as an ISO string, a `Json` field as text,
   * nested classes, arrays and records as plain objects, each field under its `alias`; a field holding `undefined` is
   * left out, as is anything the class does not declare. The class is the instance's own, or `of`. `mask_secrets`
   * writes a `secret` value as `SECRET_MASK` and `omit_hidden` leaves a `hidden` field out, at any depth, for an answer
   * to show a client.
   */
  encode: {
    <T, A extends FieldAlias> (args: AliasedEncodeArgs<T, A>): AliasedRecord<T, A>
    <T> (args: EncodeArgs<T>): Record<string, unknown>
  }

  /**
   * @description The JSON Schema (draft 2020-12) of the input a class takes, nested classes under `$defs`. A field is
   * documented with its constraints and `description`, `example`, `default` and `deprecated`, a `hidden` one is left
   * out, and those without `optional`, `default`, `fallback` or `when` are required. A `Schema` field is documented
   * with `json_schema`, or what its library gives as Standard JSON Schema, one with a `name` as a definition of that
   * name; a `OneOf` field as `oneOf` its classes.
   */
  json: (args: ClassArgs<unknown>) => JsonSchema

  /**
   * @description A class with copies of the fields of every class in `of`, a later class winning on a field they
   * share.
   *
   * @example
   *
   * ```ts
   * class Customer extends Schema.Merge({ of: [Contact, Address] }) {}
   * ```
   */
  Merge: <const C extends readonly SchemaClass<object>[]> (args: MergeArgs<C>) => MappedClass<Merged<C>>

  /**
   * @description A class with copies of the fields of `of` but `keys`; a key that is no field throws `TypeFailure`.
   */
  Omit: <T, const K extends keyof FieldsOf<T> & string> (args: KeysArgs<T, K>) => MappedClass<Omit<FieldsOf<T>, K>>

  /**
   * @description The OpenAPI components of several classes and those they nest, as `components.schemas`, and of
   * `definitions`, JSON Schemas by name; each class documented as `json` documents it, a `OneOf` field adding a
   * `discriminator` naming its `by` key and the component of each value.
   */
  openapi: (args: OpenApiArgs) => OpenApiComponents

  /**
   * @description `value` as an instance of the class `of`, or throws `ValidationFailure`, or the class given as
   * `exception`, with every issue in `args.issues`. The instance is made from the class's prototype, without running
   * its constructor; keys the class does not declare are left out, or reported with `strict: true`, nested classes
   * included. `of` may also be a Standard Schema, validated synchronously.
   *
   * @example
   *
   * ```ts
   * const search = Schema.parse({
   *   of: Search,
   *   value: request.query,
   * })
   * ```
   */
  parse: <T> (args: ParseOrThrowArgs<T>) => T | never

  /**
   * @description A class with copies of the fields of `of`, every one optional.
   *
   * @example
   *
   * ```ts
   * class UserPatch extends Schema.Partial({ of: User }) {}
   * ```
   */
  Partial: <T> (args: ClassArgs<T>) => MappedClass<Partial<FieldsOf<T>>>

  /**
   * @description A class with copies of only the fields `keys` of `of`; a key that is no field throws `TypeFailure`.
   */
  Pick: <T, const K extends keyof FieldsOf<T> & string> (args: KeysArgs<T, K>) => MappedClass<Pick<FieldsOf<T>, K>>

  /**
   * @description As `parse`, returning the instance or the issues instead of throwing.
   */
  safeParse: <T> (args: ParseArgs<T>) => SchemaResult<T>

  /**
   * @description The `decode` and `encode` of a class or a field, to spread into the `shared` of `Method.Instance` and
   * `Method.HashTable` so a cached result keeps its type: `encode` writes every value as it is, `decode` checks the
   * value as `parse` does, throwing `ValidationFailure` on one of another shape, which the cache counts as a miss.
   */
  serializer: <O extends FieldSource> (args: SourceArgs<O>) => SchemaSerializer<FieldValue<O>>
}

const safeParse = <T> ({ of, strict = false, value }: ParseArgs<T>): SchemaResult<T> => {
  if (!isStandard(of) && !isClass(of)) {
    throw new TypeFailure({ message: 'Schema.parse takes a class or a Standard Schema as of' })
  }

  const checked = isStandard(of) ? checkStandard(of, value, '') : checkClass(of, value, '', strict)

  if ('issues' in checked) {
    return {
      issues: checked.issues,
      success: false,
    }
  }

  return {
    success: true,
    value: checked.value as T,
  }
}

/**
 * @description The definitions of the classes a schema refers to, each under its name made of letters, digits, `_`,
 * `.` and `-`, referred to as `prefix` and the name; `root` is referred to as `#`. A class without a name, or two
 * classes of one name, throw `TypeFailure`. `discriminator` for OpenAPI, whose `Field.OneOf` fields add one.
 */
const collect = (decorator: string, prefix: string, discriminator: boolean, root?: SchemaClass<unknown>): Collected => {
  const defs: Record<string, JsonSchema> = {}
  const names = new Map<SchemaClass<unknown>, string>()
  const owners = new Map<string, SchemaClass<unknown>>()
  const defined = new Map<string, string>()

  const refs: Refs = {
    define: (name, definitions) => {
      Object.entries(definitions).forEach(([key, json]) => {
        const written = JSON.stringify(json)
        const known = defined.get(key)

        if (known === written) return
        if (known !== undefined || owners.has(key)) {
          throw new TypeFailure({ message: `${ decorator }: two schemas are named ${ key }` })
        }

        defined.set(key, written)
        put(defs, key, mapRefs(json, ref => Object.hasOwn(definitions, ref)
          ? { $ref: `${ prefix }${ ref }` }
          : undefined))
      })

      return { $ref: `${ prefix }${ name }` }
    },
    discriminator,
    ref: Class => {
      if (Class === root) return { $ref: '#' }

      const known = names.get(Class)

      if (known !== undefined) return { $ref: `${ prefix }${ known }` }

      const name = Class.name.replace(NOT_IN_NAME, '')

      if (name === '') throw new TypeFailure({ message: `${ decorator } takes classes with a name` })
      if (owners.has(name)) throw new TypeFailure({ message: `${ decorator }: two classes are named ${ name }` })
      if (defined.has(name)) throw new TypeFailure({ message: `${ decorator }: two schemas are named ${ name }` })

      names.set(Class, name)
      owners.set(name, Class)
      put(defs, name, {})
      put(defs, name, classJson(Class, refs))

      return { $ref: `${ prefix }${ name }` }
    },
  }

  return {
    defs,
    refs,
  }
}

/**
 * @description The `decode` (checking a value through the field) and `encode` of one field.
 */
const serializerOf = (spec: Spec): SchemaSerializer<unknown> => {
  const check = elementCheckOf(spec)
  const context = {
    by_property: {},
    input: {},
    strict: false,
  }

  return {
    decode: (value: unknown): unknown => {
      const checked = check(value, '', context)

      if (!('issues' in checked)) return checked.value

      throw new ValidationFailure({
        args: { issues: checked.issues },
        message: 'The stored value is invalid',
        method: 'decode',
        sender: 'Schema.serializer',
      })
    },
    encode: (value: unknown): unknown => encodeElement(spec, value),
  }
}

/**
 * @description Refs that write a class's JSON Schema, or a definition, in place: a class or a definition inside itself
 * as any value.
 */
const inlined = (): Refs => {
  const open = new Set<unknown>()

  const refs: Refs = {
    define: (name, definitions) => {
      const write = (key: string): JsonSchema => {
        const json = definitions[key]

        if (open.has(json)) return {}

        open.add(json)

        const schema = mapRefs(json, ref => Object.hasOwn(definitions, ref) ? write(ref) : undefined) as JsonSchema

        open.delete(json)

        return schema
      }

      return write(name)
    },
    discriminator: false,
    ref: Class => {
      if (open.has(Class)) return {}

      open.add(Class)

      const schema = classJson(Class, refs)

      open.delete(Class)

      return schema
    },
  }

  return refs
}

const PATH_SEGMENT = /([^.[\]]+)|\[(\d+)\]/g

/**
 * @description An issue's path as Standard Schema path segments: `ids[2].name` as `['ids', 2, 'name']`.
 */
const segmentsOf = (path: string): PropertyKey[] => [...path.matchAll(PATH_SEGMENT)]
  .map(([, key, index]) => index === undefined ? key as string : Number(index))

/**
 * @description A Standard Schema checking a value through one field, as `Schema.standard` gives it.
 */
const standardOf = <T> (spec: Spec): StandardSchema<T> => {
  const check = elementCheckOf(spec)
  const context = {
    by_property: {},
    input: {},
    strict: false,
  }
  const json = (): JsonSchema => documentElement(spec, inlined())

  return {
    '~standard': {
      jsonSchema: {
        input: json,
        output: json,
      },
      validate: (value: unknown) => {
        const checked = check(value, '', context)

        if (!('issues' in checked)) return { value: checked.value as T }

        return {
          issues: checked.issues.map(({ code, message, path }) => ({
            code,
            message,
            ...path === '' ? {} : { path: segmentsOf(path) },
          })),
        }
      },
      vendor: 'ts-foundation',
      version: 1,
    },
  }
}

/**
 * @description The class each `Schema.standard` of a class was made from, for `Schema.classOf`.
 */
const sources = new WeakMap<object, SchemaClass<unknown>>()

const sourceOf = (decorator: string, of: unknown): SchemaClass<unknown> => {
  if (!isClass(of)) throw new TypeFailure({ message: `${ decorator } takes a class as of` })

  return of
}

const mapped = (name: string, fields: Iterable<[string, Spec]>): MappedClass<any> => {
  const Mapped = class {}

  Object.defineProperty(Mapped, 'name', { value: name })
  defineFields(Mapped, fields)

  return Mapped
}

const keyed = (decorator: string, { keys, of }: KeysArgs<unknown, never>, picked: boolean): MappedClass<any> => {
  const source = sourceOf(decorator, of)
  const fields = fieldsOf(source)
  const chosen = new Set<string>(keys)

  chosen.forEach(key => {
    if (!fields.has(key)) throw new TypeFailure({ message: `${ decorator }: '${ key }' is not a field of ${ source.name }` })
  })

  return mapped(`${ decorator.slice('Schema.'.length) }<${ source.name }>`, [...fields].filter(([key]) => chosen.has(key) === picked))
}

function encode<T, A extends FieldAlias> (args: AliasedEncodeArgs<T, A>): AliasedRecord<T, A>
function encode<T> (args: EncodeArgs<T>): Record<string, unknown>
function encode ({
  mask_secrets = false,
  of,
  omit_hidden = false,
  value,
}: EncodeArgs<unknown>): Record<string, unknown> {
  if (!isInput(value)) throw new TypeFailure({ message: 'Schema.encode takes an object as value' })

  const Class: unknown = of ?? value.constructor

  if (!isClass(Class) || fieldsOf(Class).size === 0) {
    throw new TypeFailure({ message: 'Schema.encode takes an instance of a class with Field decorators, or the class as of' })
  }

  return encodeClass(Class, value, {
    mask_secrets,
    omit_hidden,
  }) as Record<string, unknown>
}

/**
 * @description Parsing, encoding and docs of classes with `Field` decorators: `parse` and `safeParse` turn input into
 * an instance, `encode` turns it back into plain JSON, `json` and `openapi` document it, `standard` and `serializer`
 * hand it to other libraries and caches, `Check` adds a rule on the instance, and `Omit`, `Pick`, `Partial`, `Merge`
 * and `Aliased` make classes from classes, with copies of their fields (not their methods, nor their `Check` rules), to
 * parse with, extend or nest. Hover a member for what it does.
 *
 * @example
 *
 * ```ts
 * const search = Schema.parse({
 *   of: Search,
 *   value: request.query,
 * })
 *
 * class Customer extends Schema.Merge({ of: [Contact, Address] }) {
 *
 *   @Field.Uuid()
 *   id: string
 *
 * }
 * ```
 */
export const Schema: Readonly<SchemaApi> = Object.freeze({
  Aliased: <T, A extends FieldAlias> ({ alias, of }: AliasedArgs<T, A>): AliasedClass<T, A> => {
    const decorator = 'Schema.Aliased'
    const source = sourceOf(decorator, of)

    if (typeof alias !== 'symbol') throw new TypeFailure({ message: `${ decorator } takes a FieldAlias as alias` })

    return mapped(`Aliased<${ source.name }>`, [...fieldsOf(source)].map(([key, spec]): [string, Spec] => [key, {
      ...spec,
      options: {
        ...spec.options,
        alias: aliasOf({
          alias,
          decorator,
          key,
        }),
      },
    }]))
  },
  Check: <T> ({ check, path }: SchemaCheckArgs<T>): ClassRuleDecorator<T> => {
    if (typeof check !== 'function') throw new TypeFailure({ message: 'Schema.Check takes a function as check' })
    if (path !== undefined && (typeof path !== 'string' || path === '')) {
      throw new TypeFailure({ message: 'Schema.Check takes an input key as path' })
    }

    return ruleDecorator('Schema.Check', {
      check: check as (instance: unknown) => boolean | string,
      path,
    })
  },
  standard: <O extends FieldSource> ({ of }: SourceArgs<O>): StandardSchema<FieldValue<O>> => {
    const standard = standardOf<FieldValue<O>>(specOf('Schema.standard', of))

    if (isClass(of)) sources.set(standard, of)

    return standard
  },
  classOf: <T> ({ of }: ClassOfArgs<T>): SchemaClass<T> | undefined => sources.get(of) as SchemaClass<T> | undefined,
  describe: ({ of }: ClassArgs<unknown>): FieldInfo[] => {
    const refs = inlined()

    return [...fieldsOf(sourceOf('Schema.describe', of))].map(([key, spec]) => ({
      json: documentElement(spec, refs),
      key,
      kind: spec.kind ?? 'Field',
      ...spec.source ? { of: spec.source() } : {},
      options: spec.options,
      serializer: serializerOf(spec),
      ...spec.variants ? { variants: spec.variants() } : {},
    }))
  },
  json: ({ of }: ClassArgs<unknown>): JsonSchema => {
    const source = sourceOf('Schema.json', of)
    const { defs, refs } = collect('Schema.json', '#/$defs/', false, source)

    return {
      $schema: DIALECT,
      ...classJson(source, refs),
      ...Object.keys(defs).length ? { $defs: defs } : {},
    }
  },
  openapi: ({ definitions = {}, schemas }: OpenApiArgs): OpenApiComponents => {
    const named = Object.entries(definitions)

    if (!Array.isArray(schemas)) throw new TypeFailure({ message: 'Schema.openapi takes a list of classes as schemas' })
    if (schemas.length === 0 && named.length === 0) {
      throw new TypeFailure({ message: 'Schema.openapi takes a list of classes as schemas' })
    }

    const { defs, refs } = collect('Schema.openapi', '#/components/schemas/', true)

    schemas.forEach(Class => refs.ref(sourceOf('Schema.openapi', Class)))
    named.forEach(([name, json]) => {
      if (!isDefinitionName(name)) {
        throw new TypeFailure({ message: `Schema.openapi: ${ name } is no name of letters, digits, _, . and -` })
      }

      const own: JsonSchema = { ...json }

      delete own.$schema
      refs.define(name, definitionsOf('Schema.openapi', name, own))
    })

    return { schemas: defs }
  },
  encode,
  Merge: <const C extends readonly SchemaClass<object>[]> ({ of }: MergeArgs<C>): MappedClass<Merged<C>> => {
    if (!Array.isArray(of) || of.length === 0) {
      throw new TypeFailure({ message: 'Schema.Merge takes a list of classes as of' })
    }

    const sources = of.map(Class => sourceOf('Schema.Merge', Class))
    const fields = new Map<string, Spec>()

    sources.forEach(source => fieldsOf(source).forEach((spec, key) => fields.set(key, spec)))

    return mapped(`Merge<${ sources.map(({ name }) => name).join(', ') }>`, fields)
  },
  Omit: <T, const K extends keyof FieldsOf<T> & string> (args: KeysArgs<T, K>): MappedClass<Omit<FieldsOf<T>, K>> =>
    keyed('Schema.Omit', args as KeysArgs<unknown, never>, false),
  parse: <T> (args: ParseOrThrowArgs<T>): T | never => {
    const { exception = ValidationFailure } = args || {}

    if (typeof exception !== 'function') {
      throw new TypeFailure({ message: 'Schema.parse takes a failure class as exception' })
    }

    const result = safeParse(args)

    if (result.success) return result.value

    throw new exception({
      args: { issues: result.issues },
      message: `${ isStandard(args.of) ? 'The value' : args.of.name } is invalid`,
      method: 'parse',
      sender: 'Schema',
    })
  },
  Partial: <T> ({ of }: ClassArgs<T>): MappedClass<Partial<FieldsOf<T>>> => {
    const source = sourceOf('Schema.Partial', of)

    return mapped(`Partial<${ source.name }>`, [...fieldsOf(source)].map(([key, spec]): [string, Spec] => [key, {
      ...spec,
      options: {
        ...spec.options,
        optional: true,
      },
    }]))
  },
  Pick: <T, const K extends keyof FieldsOf<T> & string> (args: KeysArgs<T, K>): MappedClass<Pick<FieldsOf<T>, K>> =>
    keyed('Schema.Pick', args as KeysArgs<unknown, never>, true),
  safeParse,
  serializer: <O extends FieldSource> ({ of }: SourceArgs<O>): SchemaSerializer<FieldValue<O>> =>
    serializerOf(specOf('Schema.serializer', of)) as SchemaSerializer<FieldValue<O>>,
})
