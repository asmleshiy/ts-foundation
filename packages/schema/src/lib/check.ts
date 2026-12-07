import { TypeFailure } from '@ts-foundation/core/exceptions'
import { isStandardSchema } from '@ts-foundation/core/utils'

import { fieldsOf, SPEC } from './registry'
import {
  Checked,
  checkField,
  Context,
  documentElement,
  EncodeContext,
  encodeElement,
  indexPathOf,
  inputKeyOf,
  isInput,
  issue,
  kindOf,
  pathOf,
  PLAIN_ENCODE,
  put,
  Refs,
  SKIPPED,
  Spec,
} from './spec'
import {
  JsonSchema,
  SchemaClass,
  SchemaInput,
  SchemaIssue,
  StandardSchema,
} from './types'

const keyPathOf = (parent: string, key: PropertyKey): string =>
  typeof key === 'number' ? indexPathOf(parent, key) : pathOf(parent, String(key))

/**
 * @description `value` keyed by the property names of `fields`: each field's value as given, read under its input key;
 * a key no field reads is left out.
 */
const byProperty = (fields: ReadonlyMap<string, Spec>, value: SchemaInput): SchemaInput => {
  const input: Record<string, unknown> = {}

  fields.forEach(({ options }, key) => {
    const name = inputKeyOf({
      key,
      options,
    })

    if (Object.hasOwn(value, name)) input[key] = value[name]
  })

  return Object.freeze(input)
}

/**
 * @description An instance of `of` made from its prototype, without its constructor, holding the checked fields of
 * `value`; or every issue found, under `parent`. With `strict`, a key the class does not read is an issue too.
 */
export const checkClass = (of: SchemaClass<unknown>, value: unknown, parent: string, strict: boolean): Checked => {
  if (!isInput(value)) return issue('invalid_type', `Invalid input: expected object, received ${ kindOf(value) }`, parent)

  const fields = fieldsOf(of)
  const instance: Record<string, unknown> = Object.create(of.prototype as object)
  const issues: SchemaIssue[] = []
  let named: SchemaInput | undefined
  const context: Context = {
    get by_property (): SchemaInput {
      named ??= byProperty(fields, value)

      return named
    },
    input: value,
    strict,
  }

  fields.forEach((spec, key) => {
    const checked = checkField(spec, key, context, parent)

    if (checked === SKIPPED) return
    if ('issues' in checked) issues.push(...checked.issues)
    else instance[key] = checked.value
  })

  if (strict) {
    const read = new Set([...fields].map(([key, { options }]) => inputKeyOf({ key, options })))

    Object
      .keys(value)
      .filter(key => !read.has(key))
      .forEach(key => issues.push({
        code: 'unrecognized_keys',
        message: `Unrecognized key: "${ key }"`,
        path: pathOf(parent, key),
      }))
  }

  return issues.length ? { issues } : { value: instance }
}

/**
 * @description The fields of `value` as a class `of` declares them, each turned back into plain JSON under its
 * `alias`; a field holding `undefined` is left out.
 */
export const encodeClass = (
  of: SchemaClass<unknown>,
  value: unknown,
  context: EncodeContext = PLAIN_ENCODE,
): unknown => {
  if (!isInput(value)) return value

  const encoded: Record<string, unknown> = {}

  fieldsOf(of).forEach((spec, key) => {
    const held = value[key]

    if (held === undefined) return
    if (context.omit_hidden && spec.options.hidden) return

    put(encoded, inputKeyOf({
      key,
      options: spec.options,
    }), encodeElement(spec, held, context))
  })

  return encoded
}

/**
 * @description The JSON Schema of the input a class takes: its fields under their `alias`, `hidden` ones left out,
 * those without `optional`, `default`, `fallback` or `when` required.
 */
export const classJson = (of: SchemaClass<unknown>, refs: Refs): JsonSchema => {
  const properties: JsonSchema = {}
  const required: string[] = []

  fieldsOf(of).forEach((spec, key) => {
    const { default: missing, fallback, hidden, optional, when } = spec.options
    const name = inputKeyOf({
      key,
      options: spec.options,
    })

    if (hidden) return

    properties[name] = documentElement(spec, refs)

    if (!optional && missing === undefined && fallback === undefined && !when) required.push(name)
  })

  return {
    properties,
    ...required.length ? { required } : {},
    type: 'object',
  }
}

/**
 * @description The JSON Schema of the input a Standard Schema takes, when its library gives one (Standard JSON
 * Schema); otherwise any value.
 */
export const standardJsonOf = (schema: StandardSchema): JsonSchema => {
  const { jsonSchema } = schema['~standard']

  if (typeof jsonSchema?.input !== 'function') return {}

  const json = { ...jsonSchema.input({ target: 'draft-2020-12' }) }

  delete json.$schema

  return json
}

/**
 * @description A value checked by a Standard Schema, its issues under `parent` with code `custom`. A schema that
 * validates asynchronously throws `TypeFailure`.
 */
export const checkStandard = (schema: StandardSchema, value: unknown, parent: string): Checked => {
  const result = schema['~standard'].validate(value)

  if (result instanceof Promise) {
    void result.catch(() => undefined)

    throw new TypeFailure({ message: 'Schema takes a Standard Schema that validates synchronously' })
  }

  if (!result.issues) return { value: result.value }

  return {
    issues: result.issues.map(({ message, path = [] }) => ({
      code: 'custom',
      message,
      path: path.reduce<string>((joined, segment) => keyPathOf(joined, typeof segment === 'object' ? segment.key : segment), parent),
    })),
  }
}

/**
 * @description The spec a `FieldSource` stands for: a field's own, or one checking an instance of a class. Anything
 * else throws `TypeFailure`.
 */
export const specOf = (decorator: string, of: unknown): Spec => {
  if (typeof of !== 'function') {
    throw new TypeFailure({ message: `${ decorator } takes a field or a class as of` })
  }

  const own = (of as Partial<Record<typeof SPEC, Spec>>)[SPEC]

  if (own) return own

  if (!isClass(of)) throw new TypeFailure({ message: `${ decorator } takes a field or a class as of` })

  return {
    encode: (value, context) => encodeClass(of, value, context),
    json: ({ ref }) => ref(of),
    options: {},
    validate: (value, path, { strict }) => checkClass(of, value, path, strict),
  }
}

/**
 * @description `true` for a class: a function that is neither a field decorator nor a Standard Schema, as an ArkType
 * type is.
 */
export const isClass = (of: unknown): of is SchemaClass<unknown> =>
  typeof of === 'function' && !(SPEC in of) && !isStandardSchema(of)

/**
 * @description `true` for a Standard Schema, an object or a function carrying `~standard`.
 */
export const isStandard = (of: unknown): of is StandardSchema => isStandardSchema(of)
