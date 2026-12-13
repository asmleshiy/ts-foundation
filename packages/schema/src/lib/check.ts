import { TypeFailure } from '@ts-foundation/core/exceptions'
import { isStandardSchema } from '@ts-foundation/core/utils'

import { fieldsOf, rulesOf, SPEC } from './registry'
import {
  Checked,
  Context,
  documentElement,
  EncodeContext,
  encodeElement,
  FieldStep,
  fieldStepOf,
  indexPathOf,
  inputKeyOf,
  isInput,
  issue,
  kindOf,
  pathOf,
  PLAIN_ENCODE,
  put,
  Refs,
  RuleStep,
  Spec,
  verdictIssueOf,
  verifyStepOf,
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
 * @description A class compiled for checking: the instances' prototype, one step per field in order, its rules (the
 * fields' `verify` in order, then its `Schema.Check` rules), each field's property and input key, and the input keys
 * it reads, for `strict`.
 */
type ClassCheck = {
  keys: readonly (readonly [key: string, name: string])[]
  prototype: object
  read: ReadonlySet<string>
  rules: readonly RuleStep[]
  steps: readonly FieldStep[]
}

const compiled = new WeakMap<SchemaClass<unknown>, ClassCheck>()

/**
 * @description The compiled check of a class, built on its first check and kept for the process: every caller, a
 * nested `Field.Object` included, reaches it.
 */
const classCheckOf = (of: SchemaClass<unknown>): ClassCheck => {
  const cached = compiled.get(of)

  if (cached) return cached

  const fields = [...fieldsOf(of)]
  const keys = fields.map(([key, { options }]) => [key, inputKeyOf({
    key,
    options,
  })] as const)
  const check: ClassCheck = {
    keys,
    prototype: of.prototype as object,
    read: new Set(keys.map(([, name]) => name)),
    rules: [
      ...fields.flatMap(([key, spec]) => verifyStepOf(key, spec) ?? []),
      ...rulesOf(of).map(({ check, path }): RuleStep => (instance, issues, parent) => {
        const found = verdictIssueOf(() => check(instance), path === undefined ? parent : pathOf(parent, path))

        if (found) issues.push(found)
      }),
    ],
    steps: fields.map(([key, spec]) => fieldStepOf(key, spec)),
  }

  compiled.set(of, check)

  return check
}

/**
 * @description Where a class's fields are checked; `by_property`, the input keyed by property names that `when` and
 * `check` read, is built on first read: each field's value as given, read under its input key, a key no field reads
 * left out.
 */
class ClassContext implements Context {

  #by_property: SchemaInput | undefined

  constructor (
    readonly input: SchemaInput,
    readonly strict: boolean,
    private readonly keys: ClassCheck['keys'],
  ) {}

  get by_property (): SchemaInput {
    this.#by_property ??= this.named()

    return this.#by_property
  }

  private named (): SchemaInput {
    const named: Record<string, unknown> = {}

    for (const [key, name] of this.keys) {
      if (Object.hasOwn(this.input, name)) named[key] = this.input[name]
    }

    return Object.freeze(named)
  }

}

/**
 * @description An instance of `of` made from its prototype, without its constructor, holding the checked fields of
 * `value`; or every issue found, under `parent`. Its rules run once every field passed. With `strict`, a key the class
 * does not read is an issue too.
 */
export const checkClass = (of: SchemaClass<unknown>, value: unknown, parent: string, strict: boolean): Checked => {
  if (!isInput(value)) return issue('invalid_type', `Invalid input: expected object, received ${ kindOf(value) }`, parent)

  const { keys, prototype, read, rules, steps } = classCheckOf(of)
  const instance: Record<string, unknown> = Object.create(prototype)
  const issues: SchemaIssue[] = []
  const context = new ClassContext(value, strict, keys)

  for (const step of steps) {
    step(value, instance, issues, context, parent)
  }

  if (issues.length === 0) {
    for (const rule of rules) {
      rule(instance, issues, parent)
    }
  }

  if (strict) {
    for (const key of Object.keys(value)) {
      if (!read.has(key)) {
        issues.push({
          code: 'unrecognized_keys',
          message: `Unrecognized key: "${ key }"`,
          path: pathOf(parent, key),
        })
      }
    }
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
 * Schema); otherwise any value. A library that cannot write it, as zod for a date, throws `TypeFailure` naming
 * `json_schema`, its error as `cause`.
 */
export const standardJsonOf = (decorator: string, schema: StandardSchema): JsonSchema | never => {
  const { jsonSchema } = schema['~standard']

  if (typeof jsonSchema?.input !== 'function') return {}

  try {
    const json = { ...jsonSchema.input({ target: 'draft-2020-12' }) }

    delete json.$schema

    return json
  }
  catch (error: unknown) {
    const reason = error instanceof Error ? error.message : String(error)

    throw new TypeFailure({
      cause: error,
      message: `${ decorator }: its library cannot write the schema's JSON Schema (${ reason }); document it with json_schema`,
    })
  }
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
 * else throws `TypeFailure`, as does a field with `verify`, which only a field of a class runs.
 */
export const specOf = (decorator: string, of: unknown): Spec => {
  const own = typeof of === 'function' ? (of as Partial<Record<typeof SPEC, Spec>>)[SPEC] : undefined

  if (own?.options.verify) throw new TypeFailure({ message: `${ decorator } takes no field with verify as of; verify runs on a field of a class` })
  if (own) return own

  const source = classSourceOf(decorator, of)

  if (!source) throw new TypeFailure({ message: `${ decorator } takes a field, a class or a function returning one as of` })

  return {
    encode: (value, context) => encodeClass(source(), value, context),
    json: ({ ref }) => ref(source()),
    options: {},
    source,
    validate: (value, path, { strict }) => checkClass(source(), value, path, strict),
  }
}

/**
 * @description A function that is neither a field decorator nor a Standard Schema, as an ArkType type is.
 */
const isPlainFunction = (of: unknown): of is (...args: never[]) => unknown =>
  typeof of === 'function' && !(SPEC in of) && !isStandardSchema(of)

/**
 * @description `true` for a class: a plain function with its own `prototype`, which every class has.
 */
export const isClass = (of: unknown): of is SchemaClass<unknown> => isPlainFunction(of) && Object.hasOwn(of, 'prototype')

/**
 * @description `true` for a lazy reference to a class, `() => Class`: a plain function without a `prototype`, as an
 * arrow function is.
 */
const isLazyClass = (of: unknown): of is () => unknown => isPlainFunction(of) && !Object.hasOwn(of, 'prototype')

/**
 * @description The class `of` names, now or lazily: a class as is, a lazy reference called on first use and kept; it
 * returning anything but a class throws `TypeFailure` then. `undefined` for anything else.
 */
export const classSourceOf = (decorator: string, of: unknown): (() => SchemaClass<unknown>) | undefined => {
  if (isClass(of)) return () => of

  if (!isLazyClass(of)) return undefined

  let resolved: SchemaClass<unknown> | undefined

  return () => {
    if (resolved) return resolved

    const Class = of()

    if (!isClass(Class)) throw new TypeFailure({ message: `${ decorator } takes a class from the function given as of` })

    resolved = Class

    return resolved
  }
}

/**
 * @description `true` for a Standard Schema, an object or a function carrying `~standard`.
 */
export const isStandard = (of: unknown): of is StandardSchema => isStandardSchema(of)
