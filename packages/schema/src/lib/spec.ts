import { z } from 'zod'

import {
  FieldOptions,
  JsonSchema,
  SchemaClass,
  SchemaInput,
  SchemaIssue,
} from './types'

/**
 * @description The outcome of one value: the value, or the issues found in it.
 */
export type Checked =
  | { issues: SchemaIssue[] }
  | { value: unknown }

/**
 * @description Where a value is checked: `input` is the object its field belongs to, as given; `by_property` the same
 * object keyed by property names, which `when` and `check` read, built on first read; `strict` whether classes reject
 * keys they do not declare.
 */
export type Context = {
  readonly by_property: SchemaInput
  input: SchemaInput
  strict: boolean
}

/**
 * @description How a JSON Schema refers to a class: `ref` returns the `$ref` to it, defining it once.
 */
export type Refs = {
  ref: (Class: SchemaClass<unknown>) => JsonSchema
}

/**
 * @description How `Schema.encode` writes a value: `mask_secrets` writes a `secret` field as `SECRET_MASK`,
 * `omit_hidden` leaves a `hidden` field out.
 */
export type EncodeContext = {
  mask_secrets: boolean
  omit_hidden: boolean
}

/**
 * @description What `Schema.encode` writes in place of a `secret` value when it masks secrets.
 */
export const SECRET_MASK = '********'

/**
 * @description Writing every value as it is, as `serializer` and the docs do.
 */
export const PLAIN_ENCODE: Readonly<EncodeContext> = Object.freeze({
  mask_secrets: false,
  omit_hidden: false,
})

/**
 * @description What a field does with a value once present: `coerce` turns a string into the field's type (the string
 * itself when it cannot), `validate` checks the value and returns it, converted, or its issues; `encode` turns a
 * checked value back into plain JSON, the value itself when left out, nested values written by the same context;
 * `json` gives the JSON Schema of its values, any value when left out.
 */
export type Spec = {
  coerce?: (text: string) => unknown
  encode?: (value: unknown, context: EncodeContext) => unknown
  json?: (refs: Refs) => JsonSchema
  kind?: string
  of?: SchemaClass<unknown>
  options: FieldOptions<any>
  validate: (value: unknown, path: string, context: Context) => Checked
}

export const SKIPPED: unique symbol = Symbol('skipped')

type InputKeyArgs = {
  key: string
  options: FieldOptions<unknown>
}

/**
 * @description The input key of a registered field: its `alias`, resolved to a string when it was decorated, else its
 * property name.
 */
export const inputKeyOf = ({ key, options }: InputKeyArgs): string => typeof options.alias === 'string' ? options.alias : key

export const pathOf = (parent: string, key: string): string => parent === '' ? key : `${ parent }.${ key }`

export const indexPathOf = (parent: string, index: number): string => `${ parent }[${ index }]`

export const kindOf = (value: unknown): string => {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'

  return typeof value
}

export const isInput = (value: unknown): value is SchemaInput =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const issue = (code: string, message: string, path: string): Checked => ({
  issues: [{
    code,
    message,
    path,
  }],
})

const valueOf = <T> (option: T | (() => T)): T => typeof option === 'function' ? (option as () => T)() : option

const thrownMessage = (caught: unknown): string => caught instanceof Error ? caught.message : String(caught)

/**
 * @description What zod builds for a failing value in place of its own error, which captures a stack trace: the
 * issues alone, all that `zodChecked` reads.
 */
class ZodIssues implements z.core.$ZodError {

  declare _zod: z.core.$ZodError['_zod']
  declare message: string
  declare name: string
  declare type: unknown

  constructor (public issues: z.core.$ZodIssue[]) {}

}

const safeParse = z.core._safeParse(ZodIssues)

/**
 * @description The issues zod found in a value, under `path`.
 */
export const zodChecked = (schema: z.ZodType, value: unknown, path: string): Checked => {
  const result = safeParse(schema, value)

  if (result.success) return { value: result.data }

  return {
    issues: result.error.issues.map(({ code, message }) => ({
      code,
      message,
      path,
    })),
  }
}

const checkValue = (spec: Spec, given: unknown, path: string, context: Context): Checked => {
  const { after, before, check, coerce = true, nullable } = spec.options

  if (given === null && nullable) return { value: null }

  let value = given

  try {
    if (before) value = before(value)
  }
  catch (caught: unknown) {
    return issue('custom', thrownMessage(caught), path)
  }

  if (coerce && spec.coerce && typeof value === 'string') value = spec.coerce(value)

  const checked = spec.validate(value, path, context)

  if ('issues' in checked) return checked

  try {
    const verdict = check?.(checked.value, context.by_property) ?? true

    if (verdict !== true) return issue('custom', typeof verdict === 'string' ? verdict : 'Invalid value', path)

    return { value: after ? after(checked.value) : checked.value }
  }
  catch (caught: unknown) {
    return issue('custom', thrownMessage(caught), path)
  }
}

const settle = (spec: Spec, checked: Checked): Checked => {
  const { fallback, message } = spec.options

  if (!('issues' in checked)) return checked
  if (fallback !== undefined) return { value: valueOf(fallback) }
  if (message === undefined) return checked

  return {
    issues: checked.issues.map(found => ({
      ...found,
      message,
    })),
  }
}

/**
 * @description A value of a field turned back into plain JSON; `null` stays `null`.
 */
/**
 * @description A value as plain JSON: `null` as is, a `secret` one as `SECRET_MASK` when the context masks secrets.
 */
export const encodeElement = (spec: Spec, value: unknown, context: EncodeContext = PLAIN_ENCODE): unknown => {
  if (value === null) return value
  if (context.mask_secrets && spec.options.secret) return SECRET_MASK

  return spec.encode ? spec.encode(value, context) : value
}

const nullableOf = (schema: JsonSchema): JsonSchema => typeof schema.type === 'string' && !('enum' in schema)
  ? {
    ...schema,
    type: [schema.type, 'null'],
  }
  : { anyOf: [schema, { type: 'null' }] }

/**
 * @description The JSON Schema of a field's values with its docs options: `nullable`, `description`, `example` (as
 * `examples`), a `default` given as a value, `deprecated`; the example and the default as `encode` gives them, and
 * neither for a `secret`, marked `writeOnly`.
 */
export const documentElement = (spec: Spec, refs: Refs): JsonSchema => {
  const { default: missing, deprecated, description, example, nullable, secret } = spec.options
  const base = spec.json ? spec.json(refs) : {}
  const schema = nullable ? nullableOf(base) : { ...base }

  if (description !== undefined) schema.description = description
  if (example !== undefined && !secret) schema.examples = [encodeElement(spec, example)]
  if (missing !== undefined && typeof missing !== 'function' && !secret) schema.default = encodeElement(spec, missing)
  if (deprecated) schema.deprecated = true
  if (secret) schema.writeOnly = true

  return schema
}

/**
 * @description Sets a key of an object as its own, `__proto__` included.
 */
export const put = (target: Record<string, unknown>, key: string, value: unknown): void => {
  Object.defineProperty(target, key, {
    configurable: true,
    enumerable: true,
    value,
    writable: true,
  })
}

/**
 * @description A value held by another field (an element, a record value, a JSON payload) through the field's
 * pipeline, with `fallback` and `message` applied.
 */
export const checkElement = (spec: Spec, given: unknown, path: string, context: Context): Checked =>
  settle(spec, checkValue(spec, given, path, context))

/**
 * @description One field of an input: `SKIPPED` when `when` is false or an optional key is missing; otherwise the
 * field's value through the pipeline, with `message` replacing the issues' messages and `fallback` replacing an
 * invalid value. Its issues are under its input key, the name its sender wrote.
 */
export const checkField = (spec: Spec, key: string, context: Context, parent: string): Checked | typeof SKIPPED => {
  const { default: missing, optional, when } = spec.options

  if (when && !when(context.by_property)) return SKIPPED

  const name = inputKeyOf({
    key,
    options: spec.options,
  })
  const path = pathOf(parent, name)
  const given = context.input[name]

  if (given === undefined) {
    if (missing !== undefined) return { value: valueOf(missing) }
    if (optional) return SKIPPED
  }

  return settle(spec, given === undefined
    ? issue('required', 'Required', path)
    : checkValue(spec, given, path, context))
}
