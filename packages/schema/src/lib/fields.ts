import { TypeFailure } from '@ts-foundation/core/exceptions'

import {
  checkClass,
  checkStandard,
  classSourceOf,
  encodeClass,
  isStandard,
  specOf,
  standardJsonOf,
} from './check'
import {
  checkBoolean,
  checkDate,
  checkFormat,
  checkNumber,
  checkPattern,
  checkString,
  EMAIL,
  emailOf,
  protocolsOf,
  protocolsPattern,
  urlOf,
  UUID,
  uuidOf,
} from './checks'
import {
  definitionsOf,
  isDefinitionName,
  refersToItself,
} from './definitions'
import { fieldDecorator, fieldsOf } from './registry'
import {
  Checked,
  documentElement,
  elementCheckOf,
  encodeElement,
  indexPathOf,
  inputKeyOf,
  isInput,
  issue,
  kindOf,
  pathOf,
  put,
  Refs,
} from './spec'
import {
  ArrayOptions,
  DateOptions,
  EnumOptions,
  EnumSource,
  EnumValue,
  FieldDecorator,
  FieldOptions,
  FieldSource,
  FieldValue,
  FloatOptions,
  JsonOptions,
  JsonSchema,
  NumberOptions,
  ObjectOptions,
  OneOfOptions,
  OneOfSource,
  OneOfValue,
  RecordOptions,
  SchemaClass,
  SchemaFieldOptions,
  SchemaIssue,
  StandardOutput,
  StandardSchema,
  StringOptions,
  UrlOptions,
} from './types'

/**
 * @description `This`, the class of the field decorated, is inferred; it types the input of `when` and `check`, and the
 * instance of `verify`.
 */
type FieldFactories = {

  /** @description Any value, kept as given. */
  Allow: <This = unknown> (args?: FieldOptions<unknown, This>) => FieldDecorator<unknown, This>

  /**
   * @description A list of `of`, a field (`Field.Int()`) or a class, each item going through its options; `min`, `max`
   * and `unique` (objects and dates compared by their JSON) bound it. For example `@Field.Array({ max: 10, of:
   * Field.Uuid() }) ids: string[]`.
   */
  Array: <O extends FieldSource, This = unknown> (args: ArrayOptions<O, This>) => FieldDecorator<FieldValue<O>[], This>

  /** @description A boolean, converted from `'true'`, `'false'`, `'1'` and `'0'`. */
  Boolean: <This = unknown> (args?: FieldOptions<boolean, This>) => FieldDecorator<boolean, This>

  /**
   * @description A `Date`, converted from ISO 8601 text (a time without a zone being UTC) and from timestamps, in digits
   * or as numbers; `min` and `max` bound it. Encoded as an ISO string.
   */
  Date: <This = unknown> (args?: DateOptions<This>) => FieldDecorator<Date, This>

  /**
   * @description An email address: dotted local parts of letters, digits and `_ ' + -`, and a domain ending in a
   * top-level domain of two letters or more; takes `String`'s options.
   */
  Email: <This = unknown> (args?: StringOptions<This>) => FieldDecorator<string, This>

  /**
   * @description One of the values of `of`, an enum object or a list; a number is converted from text. For example
   * `@Field.Enum({ of: ['new', 'sent'] }) status: 'new' | 'sent'`.
   */
  Enum: <const E extends EnumSource, This = unknown> (args: EnumOptions<E, This>) => FieldDecorator<EnumValue<E>, This>

  /**
   * @description A number, converted from numeric text; `min`, `max` and `multiple_of` bound it, `round` rounds it to
   * that many decimal places.
   */
  Float: <This = unknown> (args?: FloatOptions<This>) => FieldDecorator<number, This>

  /** @description An integer, converted from numeric text; `min`, `max` and `multiple_of` bound it. */
  Int: <This = unknown> (args?: NumberOptions<This>) => FieldDecorator<number, This>

  /**
   * @description JSON text, parsed and checked as `of`, a field or a class; a value already parsed is checked as is.
   * Encoded as text. For example `@Field.Json({ of: Field.Record({ of: Price }) }) prices: Record<string, Price>`.
   */
  Json: <O extends FieldSource, This = unknown> (args: JsonOptions<O, This>) => FieldDecorator<FieldValue<O>, This>

  /**
   * @description An instance of the class `of`, or of the class an arrow function given as `of` returns, called on
   * first use, for a class that refers to itself or to one declared below it. For example `@Field.Object({ of: Address
   * }) address: Address`.
   */
  Object: <T, This = unknown> (args: ObjectOptions<T, This>) => FieldDecorator<T, This>

  /**
   * @description An instance of one of several classes, picked by the value of the input key `by` (a discriminated
   * union); every class declares a field read under `by`. Documented as `oneOf` its classes, with a `discriminator` in
   * `Schema.openapi`. For example `@Field.OneOf({ by: 'kind', of: { bank: BankPayment, card: CardPayment } }) payment:
   * BankPayment | CardPayment`.
   */
  OneOf: <const M extends OneOfSource, This = unknown> (args: OneOfOptions<M, This>) => FieldDecorator<OneOfValue<M>, This>

  /**
   * @description An object of `of` values, a field or a class; `key` checks every key, `min` and `max` bound the count.
   * For example `@Field.Record({ key: Field.Uuid(), of: Field.Int() }) stock: Record<string, number>`.
   */
  Record: <O extends FieldSource, K extends string = string, This = unknown> (
    args: RecordOptions<O, K, This>,
  ) => FieldDecorator<Record<K, FieldValue<O>>, This>

  /**
   * @description The output of a schema of any Standard Schema library (zod, valibot, arktype), validated
   * synchronously; one validating asynchronously throws `TypeFailure` when used. Documented with `json_schema`, or what
   * its library gives as Standard JSON Schema. For example `@Field.Schema({ schema: z.string().regex(/^[a-z-]+$/) })
   * slug: string`.
   */
  Schema: <S extends StandardSchema, This = unknown> (
    args: SchemaFieldOptions<S, This>,
  ) => FieldDecorator<StandardOutput<S>, This>

  /**
   * @description A string; `trim` and `case` normalise it before `min`, `max` and `pattern` check it. For example
   * `@Field.String({ case: 'lower', max: 100, trim: true }) q: string`.
   */
  String: <This = unknown> (args?: StringOptions<This>) => FieldDecorator<string, This>

  /**
   * @description A URL, trimmed, with a protocol in `protocols` (`['http:', 'https:']` unless given); takes `String`'s
   * options.
   */
  Url: <This = unknown> (args?: UrlOptions<This>) => FieldDecorator<string, This>

  /**
   * @description A UUID of versions 1 to 8 with the RFC 9562 variant, or the nil or max UUID, in any letter case; takes
   * `String`'s options.
   */
  Uuid: <This = unknown> (args?: StringOptions<This>) => FieldDecorator<string, This>
}

const NUMERIC = /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/
const DIGITS = /^\d+$/
const ISO_DATE = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?)?$/
const ISO_ZONED = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/
const TRUE = new Set(['1', 'true'])
const FALSE = new Set(['0', 'false'])

const toNumber = (text: string): unknown => NUMERIC.test(text) ? Number(text) : text

const toBoolean = (text: string): unknown => {
  const lowered = text.trim().toLowerCase()

  if (TRUE.has(lowered)) return true
  if (FALSE.has(lowered)) return false

  return text
}

/**
 * @description A date from a timestamp in digits or an ISO 8601 string, a time without a zone being UTC.
 */
const toDate = (text: string): unknown => {
  const trimmed = text.trim()

  if (ISO_ZONED.test(trimmed)) return new Date(trimmed)
  if (DIGITS.test(trimmed)) return new Date(Number(trimmed))

  const [, day, time, zone] = ISO_DATE.exec(trimmed) ?? []

  if (day === undefined) return text
  if (time === undefined) return new Date(`${ day }T00:00:00Z`)

  return new Date(`${ day }T${ time }${ zone ?? 'Z' }`)
}

/**
 * @description `schema` without the keys it leaves undefined.
 */
const defined = (schema: JsonSchema): JsonSchema => Object.fromEntries(Object
  .entries(schema)
  .filter(([, value]) => value !== undefined))

/**
 * @description A string field's JSON Schema; `rule`, a pattern of the field's own (an email, a URL's protocols), goes
 * into `allOf` when the options give a `pattern` too, JSON Schema holding one `pattern` per schema.
 */
const stringJson = ({ max, min, pattern }: StringOptions, format?: string, rule?: string): JsonSchema => defined({
  allOf: rule !== undefined && pattern !== undefined ? [{ pattern: rule }] : undefined,
  format,
  maxLength: max,
  minLength: min,
  pattern: pattern?.source ?? rule,
  type: 'string',
})

const numberJson = (type: string, { max, min, multiple_of }: NumberOptions): JsonSchema => defined({
  maximum: max,
  minimum: min,
  multipleOf: multiple_of,
  type,
})

const stringField = (args?: StringOptions): FieldDecorator<string> => {
  const options = args || {}

  checkPattern('Field.String', options.pattern)

  return fieldDecorator('Field.String', {
    json: () => stringJson(options),
    options,
    validate: (value, path) => checkString(options, value, path),
  })
}

const emailField = (args?: StringOptions): FieldDecorator<string> => {
  const options = args || {}

  checkPattern('Field.Email', options.pattern)

  return fieldDecorator('Field.Email', {
    json: () => stringJson(options, 'email', EMAIL.source),
    options,
    validate: (value, path) => checkFormat(options, emailOf, 'Invalid email address', value, path),
  })
}

const urlField = (args?: UrlOptions): FieldDecorator<string> => {
  const options = args || {}
  const protocols = protocolsOf(options.protocols)
  const json = stringJson(options, 'uri', protocolsPattern(protocols))

  checkPattern('Field.Url', options.pattern)

  return fieldDecorator('Field.Url', {
    json: () => json,
    options,
    validate: (value, path) => checkFormat(options, urlOf(protocols), 'Invalid URL', value, path),
  })
}

const uuidField = (args?: StringOptions): FieldDecorator<string> => {
  const options = args || {}

  checkPattern('Field.Uuid', options.pattern)

  return fieldDecorator('Field.Uuid', {
    json: () => stringJson(options, 'uuid', UUID.source),
    options,
    validate: (value, path) => checkFormat(options, uuidOf, 'Invalid UUID', value, path),
  })
}

const floatField = (args?: FloatOptions): FieldDecorator<number> => {
  const { round } = args || {}

  return fieldDecorator('Field.Float', {
    coerce: toNumber,
    json: () => numberJson('number', args || {}),
    options: args || {},
    validate: (value, path): Checked => {
      const checked = checkNumber(args || {}, value, path)

      if ('issues' in checked || round === undefined) return checked

      return { value: Number((checked.value as number).toFixed(round)) }
    },
  })
}

const dateField = (args?: DateOptions): FieldDecorator<Date> => {
  return fieldDecorator('Field.Date', {
    coerce: toDate,
    encode: value => value instanceof Date ? value.toISOString() : value,
    json: () => ({
      format: 'date-time',
      type: 'string',
    }),
    options: args || {},
    validate: (value, path) => checkDate(args || {}, typeof value === 'number' ? new Date(value) : value, path),
  })
}

const enumField = <const E extends EnumSource> (args: EnumOptions<E>): FieldDecorator<EnumValue<E>> => {
  const { of } = args || {}

  if (typeof of !== 'object' || of === null) {
    throw new TypeFailure({ message: 'Field.Enum takes an enum or an array of values as of' })
  }

  const values: unknown[] = Array.isArray(of)
    ? [...of]
    : Object
      .entries(of)
      .filter(([key]) => Number.isNaN(Number(key)))
      .map(([, value]) => value)
  const allowed = new Set(values)
  const expected = values.map(value => JSON.stringify(value)).join('|')

  const types = new Set(values.map(value => typeof value))
  const json: JsonSchema = types.size === 1
    ? {
      enum: values,
      type: types.has('number') ? 'number' : 'string',
    }
    : { enum: values }

  return fieldDecorator('Field.Enum', {
    json: () => json,
    coerce: (text: string): unknown => {
      const number = toNumber(text)

      return !allowed.has(text) && allowed.has(number) ? number : text
    },
    options: args,
    validate: (value, path) => allowed.has(value)
      ? { value }
      : issue('invalid_value', `Invalid option: expected one of ${ expected }`, path),
  })
}

const objectField = <T> (args: ObjectOptions<T>): FieldDecorator<T> => {
  const { of } = args || {}
  const source = classSourceOf('Field.Object', of)

  if (!source) throw new TypeFailure({ message: 'Field.Object takes a class or a function returning one as of' })

  return fieldDecorator('Field.Object', {
    encode: (value, context) => encodeClass(source(), value, context),
    json: ({ ref }) => ref(source()),
    options: args,
    source,
    validate: (value, path, { strict }) => checkClass(source(), value, path, strict),
  })
}

/**
 * @description One class of a `Field.OneOf`: the value of `by` choosing it as `tag`, and the property of its field read
 * under `by` as `key`.
 */
type Variant = {
  Class: SchemaClass<unknown>
  key: string
  tag: string
}

/**
 * @description The variants of a `Field.OneOf`, resolved on first call and kept: each class's lazy reference called,
 * and its field read under `by` found; a class without one throws `TypeFailure` then.
 */
const variantsOf = (by: string, sources: readonly (readonly [tag: string, source: () => SchemaClass<unknown>])[]): () => ReadonlyMap<string, Variant> => {
  let resolved: ReadonlyMap<string, Variant> | undefined

  return () => {
    if (resolved) return resolved

    resolved = new Map(sources.map(([tag, source]) => {
      const Class = source()
      const declared = [...fieldsOf(Class)].find(([key, { options }]) => inputKeyOf({
        key,
        options,
      }) === by)

      if (!declared) throw new TypeFailure({ message: `Field.OneOf takes classes declaring ${ by }; ${ Class.name } does not` })

      return [tag, {
        Class,
        key: declared[0],
        tag,
      }]
    }))

    return resolved
  }
}

/**
 * @description The variant an instance is written by: the one whose class made it, else one it is an instance of,
 * else the one its `by` field names.
 */
const variantOfInstance = (variants: ReadonlyMap<string, Variant>, value: Readonly<Record<string, unknown>>): Variant | undefined => {
  const all = [...variants.values()]
  const prototype: unknown = Object.getPrototypeOf(value)

  return all.find(({ Class }) => Class.prototype === prototype)
    ?? all.find(({ Class }) => value instanceof Class)
    ?? all.find(({ key, tag }) => {
      const held = value[key]

      return (typeof held === 'string' || typeof held === 'number') && String(held) === tag
    })
}

const oneOfField = <M extends OneOfSource> (args: OneOfOptions<M>): FieldDecorator<OneOfValue<M>> => {
  const { by, of } = args || {}

  if (typeof by !== 'string' || by === '') throw new TypeFailure({ message: 'Field.OneOf takes an input key as by' })
  if (!isInput(of) || Object.keys(of).length === 0) {
    throw new TypeFailure({ message: 'Field.OneOf takes a map of its by values to classes as of' })
  }

  const sources = Object.entries(of).map(([tag, given]) => {
    const source = classSourceOf('Field.OneOf', given)

    if (!source) throw new TypeFailure({ message: `Field.OneOf takes a class or a function returning one for ${ tag }` })

    return [tag, source] as const
  })
  const variants = variantsOf(by, sources)
  const expected = sources.map(([tag]) => JSON.stringify(tag)).join('|')

  return fieldDecorator('Field.OneOf', {
    encode: (value, context) => {
      if (!isInput(value)) return value

      const variant = variantOfInstance(variants(), value)

      if (!variant) throw new TypeFailure({ message: `Field.OneOf: the value is of none of its classes, nor names one by ${ by }` })

      return encodeClass(variant.Class, value, context)
    },
    json: refs => {
      const written = [...variants().values()].map(({ Class, tag }) => [tag, refs.ref(Class)] as const)
      const schema: JsonSchema = { oneOf: written.map(([, ref]) => ref) }

      if (!refs.discriminator) return schema

      return {
        ...schema,
        discriminator: {
          mapping: Object.fromEntries(written.map(([tag, ref]) => [tag, ref.$ref])),
          propertyName: by,
        },
      }
    },
    options: args,
    validate: (value, path, { strict }) => {
      const resolved = variants()

      if (!isInput(value)) return issue('invalid_type', `Invalid input: expected object, received ${ kindOf(value) }`, path)

      const chosen = value[by]
      const variant = typeof chosen === 'string' || typeof chosen === 'number' ? resolved.get(String(chosen)) : undefined

      if (!variant) return issue('invalid_union', `Invalid option: expected ${ by } to be one of ${ expected }`, pathOf(path, by))

      return checkClass(variant.Class, value, path, strict)
    },
    variants: () => Object.fromEntries([...variants().values()].map(({ Class, tag }) => [tag, Class])),
  })
}

/**
 * @description What tells items apart for `unique`: a primitive itself, an object or a date by its JSON.
 */
const uniqueKeyOf = (value: unknown): unknown =>
  typeof value === 'object' && value !== null ? `json:${ JSON.stringify(value) }` : value

const arrayField = <O extends FieldSource> (args: ArrayOptions<O>): FieldDecorator<FieldValue<O>[]> => {
  const { max, min, of, unique } = args || {}
  const element = specOf('Field.Array', of)
  const checkItem = elementCheckOf(element)

  return fieldDecorator('Field.Array', {
    json: refs => defined({
      items: documentElement(element, refs),
      maxItems: max,
      minItems: min,
      type: 'array',
      uniqueItems: unique || undefined,
    }),
    encode: (value, context) => Array.isArray(value)
      ? value.map((item: unknown) => encodeElement(element, item, context))
      : value,
    options: args,
    validate: (value, path, context): Checked => {
      if (!Array.isArray(value)) return issue('invalid_type', `Invalid input: expected array, received ${ kindOf(value) }`, path)
      if (min !== undefined && value.length < min) return issue('too_small', `Too small: expected array to have >=${ min } items`, path)
      if (max !== undefined && value.length > max) return issue('too_big', `Too big: expected array to have <=${ max } items`, path)

      const issues: SchemaIssue[] = []
      const items: unknown[] = []

      value.forEach((item: unknown, index) => {
        const checked = checkItem(item, indexPathOf(path, index), context)

        if ('issues' in checked) issues.push(...checked.issues)
        else items.push(checked.value)
      })

      if (issues.length) return { issues }
      if (unique && new Set(items.map(uniqueKeyOf)).size !== items.length) {
        return issue('not_unique', 'Invalid input: expected unique items', path)
      }

      return { value: items }
    },
  })
}

const recordField = <O extends FieldSource, K extends string = string> (args: RecordOptions<O, K>): FieldDecorator<Record<K, FieldValue<O>>> => {
  const { key, max, min, of } = args || {}
  const element = specOf('Field.Record', of)
  const keySpec = key === undefined ? undefined : specOf('Field.Record', key)
  const checkItem = elementCheckOf(element)
  const checkKey = keySpec ? elementCheckOf(keySpec) : undefined

  return fieldDecorator('Field.Record', {
    json: refs => defined({
      additionalProperties: documentElement(element, refs),
      maxProperties: max,
      minProperties: min,
      propertyNames: keySpec ? documentElement(keySpec, refs) : undefined,
      type: 'object',
    }),
    encode: (value, context): unknown => {
      if (!isInput(value)) return value

      const encoded: Record<string, unknown> = {}

      Object
        .entries(value)
        .forEach(([name, item]) => put(encoded, name, encodeElement(element, item, context)))

      return encoded
    },
    options: args,
    validate: (value, path, context): Checked => {
      if (!isInput(value)) return issue('invalid_type', `Invalid input: expected object, received ${ kindOf(value) }`, path)

      const entries = Object.entries(value)

      if (min !== undefined && entries.length < min) return issue('too_small', `Too small: expected record to have >=${ min } keys`, path)
      if (max !== undefined && entries.length > max) return issue('too_big', `Too big: expected record to have <=${ max } keys`, path)

      const issues: SchemaIssue[] = []
      const record: Record<string, unknown> = {}

      entries.forEach(([name, item]) => {
        const at = pathOf(path, name)
        const checkedKey = checkKey ? checkKey(name, at, context) : { value: name }

        if ('issues' in checkedKey) {
          issues.push(...checkedKey.issues)

          return
        }

        const checked = checkItem(item, at, context)

        if ('issues' in checked) issues.push(...checked.issues)
        else {
          put(record, String(checkedKey.value), checked.value)
        }
      })

      return issues.length ? { issues } : { value: record }
    },
  })
}

const jsonField = <O extends FieldSource> (args: JsonOptions<O>): FieldDecorator<FieldValue<O>> => {
  const { of } = args || {}
  const element = specOf('Field.Json', of)
  const checkPayload = elementCheckOf(element)

  return fieldDecorator('Field.Json', {
    json: refs => ({
      contentMediaType: 'application/json',
      contentSchema: documentElement(element, refs),
      type: 'string',
    }),
    encode: (value, context) => JSON.stringify(encodeElement(element, value, context)),
    options: args,
    validate: (value, path, context): Checked => {
      if (typeof value !== 'string') return checkPayload(value, path, context)

      let payload: unknown

      try {
        payload = JSON.parse(value)
      }
      catch {
        return issue('invalid_format', 'Invalid JSON', path)
      }

      return checkPayload(payload, path, context)
    },
  })
}

/**
 * @description How a `Field.Schema` field writes its JSON Schema: in place, or as definitions under its name, which a
 * schema referring to itself requires.
 */
const schemaJsonOf = (name: string | undefined, json: JsonSchema): ((refs: Refs) => JsonSchema) | never => {
  if (name !== undefined) {
    const definitions = definitionsOf('Field.Schema', name, json)

    return refs => refs.define(name, definitions)
  }

  if (refersToItself(json)) {
    throw new TypeFailure({ message: 'Field.Schema takes a name for a schema that refers to itself' })
  }

  return () => json
}

const schemaField = <S extends StandardSchema> (args: SchemaFieldOptions<S>): FieldDecorator<StandardOutput<S>> => {
  const { json_schema, name, schema } = args || {}

  if (!isStandard(schema)) {
    throw new TypeFailure({ message: 'Field.Schema takes a Standard Schema as schema' })
  }

  if (name !== undefined && !isDefinitionName(name)) {
    throw new TypeFailure({ message: 'Field.Schema takes a name made of letters, digits, _, . and -' })
  }

  const json: JsonSchema = json_schema === undefined ? standardJsonOf('Field.Schema', schema) : { ...json_schema }

  delete json.$schema

  return fieldDecorator('Field.Schema', {
    json: schemaJsonOf(name, json),
    options: args,
    validate: (value, path) => checkStandard(schema, value, path),
  })
}

/**
 * @description Field decorators: each declares a field of a class for `Schema.parse`, in both decorator forms, with
 * the options every field takes (`FieldOptions`) and those of its type. A string is converted into the field's type
 * before it is checked, unless `coerce: false`. `Array`, `Record` and `Json` take a field or a class as `of`, so they
 * compose: `Field.Json({ of: Field.Record({ of: Price }) })`. Hover a member for what it takes.
 *
 * @example
 *
 * ```ts
 * class Search {
 *
 *   @Field.String({
 *     case: 'lower',
 *     trim: true,
 *   })
 *   q: string
 *
 *   @Field.Int({
 *     default: 20,
 *     max: 100,
 *     min: 1,
 *   })
 *   limit: number
 *
 *   @Field.Date({ optional: true })
 *   from?: Date
 *
 * }
 * ```
 */
export const Field: Readonly<FieldFactories> = Object.freeze({
  Allow: (args?: FieldOptions<unknown>): FieldDecorator<unknown> => fieldDecorator('Field.Allow', {
    options: args || {},
    validate: value => ({ value }),
  }),
  Array: arrayField,
  Boolean: (args?: FieldOptions<boolean>): FieldDecorator<boolean> => fieldDecorator('Field.Boolean', {
    coerce: toBoolean,
    json: () => ({ type: 'boolean' }),
    options: args || {},
    validate: checkBoolean,
  }),
  Date: dateField,
  Email: emailField,
  Enum: enumField,
  Float: floatField,
  Int: (args?: NumberOptions): FieldDecorator<number> => fieldDecorator('Field.Int', {
    coerce: toNumber,
    json: () => numberJson('integer', args || {}),
    options: args || {},
    validate: (value, path) => checkNumber({
      ...args,
      int: true,
    }, value, path),
  }),
  Json: jsonField,
  Object: objectField,
  OneOf: oneOfField,
  Record: recordField,
  Schema: schemaField,
  String: stringField,
  Url: urlField,
  Uuid: uuidField,
})
