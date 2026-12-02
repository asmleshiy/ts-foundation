import { TypeFailure } from '@ts-foundation/core/exceptions'
import { z } from 'zod'

import {
  checkClass,
  checkStandard,
  encodeClass,
  isClass,
  specOf,
  standardJsonOf,
} from './check'
import { fieldDecorator } from './registry'
import {
  Checked,
  checkElement,
  documentElement,
  encodeElement,
  indexPathOf,
  isInput,
  issue,
  kindOf,
  pathOf,
  put,
  zodChecked,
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
  RecordOptions,
  SchemaFieldOptions,
  SchemaIssue,
  StandardOutput,
  StandardSchema,
  StringOptions,
} from './types'

/**
 * @description `This`, the class of the field decorated, is inferred; it types the input of `when` and `check`.
 */
type FieldFactories = {
  Allow: <This = unknown> (args?: FieldOptions<unknown, This>) => FieldDecorator<unknown, This>
  Array: <O extends FieldSource, This = unknown> (args: ArrayOptions<O, This>) => FieldDecorator<FieldValue<O>[], This>
  Boolean: <This = unknown> (args?: FieldOptions<boolean, This>) => FieldDecorator<boolean, This>
  Date: <This = unknown> (args?: DateOptions<This>) => FieldDecorator<Date, This>
  Email: <This = unknown> (args?: StringOptions<This>) => FieldDecorator<string, This>
  Enum: <const E extends EnumSource, This = unknown> (args: EnumOptions<E, This>) => FieldDecorator<EnumValue<E>, This>
  Float: <This = unknown> (args?: FloatOptions<This>) => FieldDecorator<number, This>
  Int: <This = unknown> (args?: NumberOptions<This>) => FieldDecorator<number, This>
  Json: <O extends FieldSource, This = unknown> (args: JsonOptions<O, This>) => FieldDecorator<FieldValue<O>, This>
  Object: <T, This = unknown> (args: ObjectOptions<T, This>) => FieldDecorator<T, This>
  Record: <O extends FieldSource, K extends string = string, This = unknown> (
    args: RecordOptions<O, K, This>,
  ) => FieldDecorator<Record<K, FieldValue<O>>, This>
  Schema: <S extends StandardSchema, This = unknown> (
    args: SchemaFieldOptions<S, This>,
  ) => FieldDecorator<StandardOutput<S>, This>
  String: <This = unknown> (args?: StringOptions<This>) => FieldDecorator<string, This>
  Url: <This = unknown> (args?: StringOptions<This>) => FieldDecorator<string, This>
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

const stringSchema = ({ case: letters, max, min, pattern, trim }: StringOptions): z.ZodString => {
  let schema = z.string()

  if (trim) schema = schema.trim()
  if (letters === 'lower') schema = schema.toLowerCase()
  if (letters === 'upper') schema = schema.toUpperCase()
  if (min !== undefined) schema = schema.min(min)
  if (max !== undefined) schema = schema.max(max)
  if (pattern !== undefined) schema = schema.regex(pattern)

  return schema
}

const numberSchema = (base: z.ZodNumber, { max, min, multiple_of }: NumberOptions): z.ZodNumber => {
  let schema = base

  if (min !== undefined) schema = schema.min(min)
  if (max !== undefined) schema = schema.max(max)
  if (multiple_of !== undefined) schema = schema.multipleOf(multiple_of)

  return schema
}

/**
 * @description `schema` without the keys it leaves undefined.
 */
const defined = (schema: JsonSchema): JsonSchema => Object.fromEntries(Object
  .entries(schema)
  .filter(([, value]) => value !== undefined))

const stringJson = ({ max, min, pattern }: StringOptions, format?: string): JsonSchema => defined({
  format,
  maxLength: max,
  minLength: min,
  pattern: pattern?.source,
  type: 'string',
})

const numberJson = (type: string, { max, min, multiple_of }: NumberOptions): JsonSchema => defined({
  maximum: max,
  minimum: min,
  multipleOf: multiple_of,
  type,
})

type ZodField = {
  coerce?: (text: string) => unknown
  decorator: string
  json: JsonSchema
  options: FieldOptions<any>
  schema: z.ZodType
}

const zodField = <T> ({ coerce, decorator, json, options, schema }: ZodField): FieldDecorator<T> =>
  fieldDecorator(decorator, {
    ...coerce ? { coerce } : {},
    json: () => json,
    options,
    validate: (value, path) => zodChecked(schema, value, path),
  })

const formatField = (decorator: string, format: z.ZodType<string, string>, name: string) => (args?: StringOptions): FieldDecorator<string> =>
  zodField({
    decorator,
    json: stringJson(args || {}, name),
    options: args || {},
    schema: stringSchema(args || {}).pipe(format),
  })

const floatField = (args?: FloatOptions): FieldDecorator<number> => {
  const { round } = args || {}
  const schema = numberSchema(z.number(), args || {})

  return fieldDecorator('Field.Float', {
    coerce: toNumber,
    json: () => numberJson('number', args || {}),
    options: args || {},
    validate: (value, path): Checked => {
      const checked = zodChecked(schema, value, path)

      if ('issues' in checked || round === undefined) return checked

      return { value: Number((checked.value as number).toFixed(round)) }
    },
  })
}

const dateField = (args?: DateOptions): FieldDecorator<Date> => {
  const { max, min } = args || {}

  let schema = z.date()

  if (min !== undefined) schema = schema.min(min)
  if (max !== undefined) schema = schema.max(max)

  return fieldDecorator('Field.Date', {
    coerce: toDate,
    encode: value => value instanceof Date ? value.toISOString() : value,
    json: () => ({
      format: 'date-time',
      type: 'string',
    }),
    options: args || {},
    validate: (value, path) => zodChecked(schema, typeof value === 'number' ? new Date(value) : value, path),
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

  if (!isClass(of)) throw new TypeFailure({ message: 'Field.Object takes a class as of' })

  return fieldDecorator('Field.Object', {
    encode: (value, context) => encodeClass(of, value, context),
    of,
    json: ({ ref }) => ref(of),
    options: args,
    validate: (value, path, { strict }) => checkClass(of, value, path, strict),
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
        const checked = checkElement(element, item, indexPathOf(path, index), context)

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
        const checkedKey = keySpec ? checkElement(keySpec, name, at, context) : { value: name }

        if ('issues' in checkedKey) {
          issues.push(...checkedKey.issues)

          return
        }

        const checked = checkElement(element, item, at, context)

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

  return fieldDecorator('Field.Json', {
    json: refs => ({
      contentMediaType: 'application/json',
      contentSchema: documentElement(element, refs),
      type: 'string',
    }),
    encode: (value, context) => JSON.stringify(encodeElement(element, value, context)),
    options: args,
    validate: (value, path, context): Checked => {
      if (typeof value !== 'string') return checkElement(element, value, path, context)

      let payload: unknown

      try {
        payload = JSON.parse(value)
      }
      catch {
        return issue('invalid_format', 'Invalid JSON', path)
      }

      return checkElement(element, payload, path, context)
    },
  })
}

const schemaField = <S extends StandardSchema> (args: SchemaFieldOptions<S>): FieldDecorator<StandardOutput<S>> => {
  const { json_schema, schema } = args || {}

  if (typeof schema !== 'object' || schema === null || !('~standard' in schema)) {
    throw new TypeFailure({ message: 'Field.Schema takes a Standard Schema as schema' })
  }

  const json = json_schema ?? standardJsonOf(schema)

  return fieldDecorator('Field.Schema', {
    json: () => json,
    options: args,
    validate: (value, path) => checkStandard(schema, value, path),
  })
}

/**
 * @description Field decorators: each declares a field of a class for `Schema.parse`, in both decorator forms, with
 * the options of `FieldOptions` and those of its type. Strings are converted into the field's type before it is
 * checked: `Int` and `Float` from numbers in text, `Boolean` from `'true'`, `'false'`, `'1'` and `'0'`, `Date` from
 * ISO 8601 strings (a time without a zone being UTC) and timestamps, which it also takes as numbers, `Enum` a number
 * from text. `Allow` keeps the value as given.
 *
 * `Array`, `Record` and `Json` take a field or a class as `of`, each element going through that field's options, and
 * compose: `Field.Json({ of: Field.Record({ of: Price }) })`. `Object` takes a class. `Json` parses a string and
 * checks the result, or checks a value already parsed. `Schema` takes a schema of any Standard Schema library; one
 * that validates asynchronously throws `TypeFailure` when used.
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
  Boolean: (args?: FieldOptions<boolean>): FieldDecorator<boolean> => zodField({
    coerce: toBoolean,
    decorator: 'Field.Boolean',
    json: { type: 'boolean' },
    options: args || {},
    schema: z.boolean(),
  }),
  Date: dateField,
  Email: formatField('Field.Email', z.email(), 'email'),
  Enum: enumField,
  Float: floatField,
  Int: (args?: NumberOptions): FieldDecorator<number> => zodField({
    coerce: toNumber,
    decorator: 'Field.Int',
    json: numberJson('integer', args || {}),
    options: args || {},
    schema: numberSchema(z.int(), args || {}),
  }),
  Json: jsonField,
  Object: objectField,
  Record: recordField,
  Schema: schemaField,
  String: (args?: StringOptions): FieldDecorator<string> => zodField({
    decorator: 'Field.String',
    json: stringJson(args || {}),
    options: args || {},
    schema: stringSchema(args || {}),
  }),
  Url: formatField('Field.Url', z.url(), 'uri'),
  Uuid: formatField('Field.Uuid', z.uuid(), 'uuid'),
})
