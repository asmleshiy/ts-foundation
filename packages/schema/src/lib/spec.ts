import { Definitions } from './definitions'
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
 * @description How a JSON Schema refers to a class or to named definitions: `ref` returns the `$ref` to a class,
 * defining it once; `define` writes definitions (`Definitions`) and returns the `$ref` to the one under `name`;
 * `discriminator` whether a `Field.OneOf` adds OpenAPI's `discriminator` to its `oneOf`.
 */
export type Refs = {
  define: (name: string, definitions: Definitions) => JsonSchema
  discriminator: boolean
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
 * `json` gives the JSON Schema of its values, any value when left out. `source` is the class a `Field.Object` holds,
 * `variants` the classes of a `Field.OneOf` by the values of its key, both resolved on first call.
 */
export type Spec = {
  coerce?: (text: string) => unknown
  encode?: (value: unknown, context: EncodeContext) => unknown
  json?: (refs: Refs) => JsonSchema
  kind?: string
  options: FieldOptions<any>
  source?: () => SchemaClass<unknown>
  validate: (value: unknown, path: string, context: Context) => Checked
  variants?: () => Readonly<Record<string, SchemaClass<unknown>>>
}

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
 * @description A check of one value through a field, compiled once: `nullable`, `before`, `coerce`, the field's own
 * `validate`, `check` and `after`, then `fallback` and `message`, each stage present only when the field sets it.
 */
export type ElementCheck = (given: unknown, path: string, context: Context) => Checked

const settleOf = (spec: Spec): ((checked: Checked) => Checked) | undefined => {
  const { fallback, message } = spec.options

  if (fallback !== undefined) return checked => 'issues' in checked ? { value: valueOf(fallback) } : checked
  if (message === undefined) return undefined

  return checked => 'issues' in checked
    ? {
      issues: checked.issues.map(found => ({
        ...found,
        message,
      })),
    }
    : checked
}

const validateOf = (spec: Spec): ElementCheck => {
  const { coerce = true } = spec.options
  const { coerce: convert, validate } = spec

  if (!coerce || !convert) return validate

  return (given, path, context) => validate(typeof given === 'string' ? convert(given) : given, path, context)
}

const checkedOf = (spec: Spec, inner: ElementCheck): ElementCheck => {
  const { after, check } = spec.options

  if (!check && !after) return inner

  return (given, path, context) => {
    const checked = inner(given, path, context)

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
}

const beforeOf = (spec: Spec, inner: ElementCheck): ElementCheck => {
  const { before } = spec.options

  if (!before) return inner

  return (given, path, context) => {
    let value: unknown

    try {
      value = before(given)
    }
    catch (caught: unknown) {
      return issue('custom', thrownMessage(caught), path)
    }

    return inner(value, path, context)
  }
}

/**
 * @description The compiled check of a value held by a field or by another field (an element, a record value, a JSON
 * payload), with `fallback` and `message` applied. Built once, when the field holding it is declared or its class
 * first checked.
 */
export const elementCheckOf = (spec: Spec): ElementCheck => {
  const { nullable } = spec.options
  const piped = beforeOf(spec, checkedOf(spec, validateOf(spec)))
  const nulled: ElementCheck = nullable ? (given, path, context) => given === null ? { value: null } : piped(given, path, context) : piped
  const settle = settleOf(spec)

  return settle ? (given, path, context) => settle(nulled(given, path, context)) : nulled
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
 * @description A rule of a class, compiled once: run on the parsed instance once every field passed, it pushes its
 * issue, under `parent`.
 */
export type RuleStep = (instance: Record<string, unknown>, issues: SchemaIssue[], parent: string) => void

/**
 * @description The issue a rule's verdict makes at `path`: none for `true`, a message's own, `Invalid value` for
 * anything else; a rule that throws gives its error's message. Code `custom`.
 */
export const verdictIssueOf = (run: () => unknown, path: string): SchemaIssue | undefined => {
  try {
    const verdict = run()

    if (verdict === true) return undefined

    return {
      code: 'custom',
      message: typeof verdict === 'string' ? verdict : 'Invalid value',
      path,
    }
  }
  catch (caught: unknown) {
    return {
      code: 'custom',
      message: thrownMessage(caught),
      path,
    }
  }
}

/**
 * @description A field's `verify`, compiled once: run on its value and the instance, its issue under its input key,
 * with `message` applied; not run for a field left out or `null`. `undefined` for a field without one.
 */
export const verifyStepOf = (key: string, spec: Spec): RuleStep | undefined => {
  const { message, verify } = spec.options

  if (!verify) return undefined

  const name = inputKeyOf({
    key,
    options: spec.options,
  })

  return (instance, issues, parent) => {
    if (!Object.hasOwn(instance, key) || instance[key] === null) return

    const found = verdictIssueOf(() => verify(instance[key], instance), pathOf(parent, name))

    if (!found) return

    issues.push(message === undefined
      ? found
      : {
        ...found,
        message,
      })
  }
}

/**
 * @description One field of a class, compiled once: it writes the field's value into `instance` or pushes its issues,
 * and leaves the field out when `when` is false or an optional key is missing. A missing key takes `default`, else is
 * `Required`, with `fallback` and `message` applied. Its issues are under its input key, the name its sender wrote.
 */
export type FieldStep = (
  input: SchemaInput,
  instance: Record<string, unknown>,
  issues: SchemaIssue[],
  context: Context,
  parent: string,
) => void

export const fieldStepOf = (key: string, spec: Spec): FieldStep => {
  const { default: missing, optional, when } = spec.options
  const name = inputKeyOf({
    key,
    options: spec.options,
  })
  const check = elementCheckOf(spec)
  const settle = settleOf(spec)

  return (input, instance, issues, context, parent) => {
    if (when && !when(context.by_property)) return

    const given = input[name]

    if (given === undefined && missing !== undefined) {
      instance[key] = valueOf(missing)

      return
    }

    if (given === undefined && optional) return

    const path = pathOf(parent, name)
    let checked: Checked

    if (given === undefined) {
      const required = issue('required', 'Required', path)

      checked = settle ? settle(required) : required
    }
    else checked = check(given, path, context)

    if (!('issues' in checked)) {
      instance[key] = checked.value

      return
    }

    for (const found of checked.issues) {
      issues.push(found)
    }
  }
}
