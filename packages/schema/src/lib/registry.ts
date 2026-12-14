import { TypeFailure } from '@ts-foundation/core/exceptions'

import { aliasOf } from './alias'
import { MetadataHolder } from './metadata'
import { Spec } from './spec'
import { FieldDecorator, SchemaClass } from './types'

const FIELDS: unique symbol = Symbol.for('@ts-foundation/schema/fields')

const RULES: unique symbol = Symbol.for('@ts-foundation/schema/rules')

export const SPEC: unique symbol = Symbol.for('@ts-foundation/schema/spec')

type Fields = Map<string, Spec>

/**
 * @description A class's own `Schema.Check` rules, in the order written: the instance in, the issue's input key out.
 */
export type ClassRule = {
  check: (instance: unknown) => boolean | string
  path?: string
}

type Holder = {
  [FIELDS]?: Fields
  [RULES]?: ClassRule[]
}

type FieldContext = {
  kind: string
  metadata: object
  name: string | symbol
  private: boolean
  static: boolean
}

const known = new WeakMap<object, ReadonlyMap<string, Spec>>()

const isFieldContext = (value: unknown): value is FieldContext =>
  typeof value === 'object' && value !== null && 'kind' in value && 'metadata' in value

const ownFields = (holder: Holder): Fields => {
  if (!Object.hasOwn(holder, FIELDS)) holder[FIELDS] = new Map()

  return holder[FIELDS] as Fields
}

const register = (holder: Holder, key: string | symbol, spec: Spec, decorator: string): void => {
  if (typeof key !== 'string') {
    throw new TypeFailure({ message: `${ decorator } takes a field named by a string` })
  }

  const fields = ownFields(holder)

  if (fields.has(key)) {
    throw new TypeFailure({ message: `${ decorator }: the field '${ key }' already has a Field decorator` })
  }

  const { alias } = spec.options

  if (typeof alias !== 'symbol') {
    fields.set(key, spec)

    return
  }

  fields.set(key, {
    ...spec,
    options: {
      ...spec.options,
      alias: aliasOf({
        alias,
        decorator,
        key,
      }),
    },
  })
}

/**
 * @description A field decorator for `spec`, in both forms, carrying `spec` for the fields that take others as `of`.
 * A static or private field throws `TypeFailure`.
 */
export const fieldDecorator = <T> (decorator: string, given: Spec): FieldDecorator<T> => {
  if (given.options.verify !== undefined && typeof given.options.verify !== 'function') {
    throw new TypeFailure({ message: `${ decorator } takes a function as verify` })
  }

  const spec: Spec = {
    ...given,
    kind: decorator,
  }

  const decorate = (first: unknown, second: unknown): void => {
    if (isFieldContext(second)) {
      if (second.kind !== 'field' || second.static || second.private) {
        throw new TypeFailure({ message: `${ decorator } takes a public instance field` })
      }

      register(second.metadata, second.name, spec, decorator)

      return
    }

    if (typeof first === 'function') {
      throw new TypeFailure({ message: `${ decorator } takes a public instance field` })
    }

    register((first as object).constructor as Holder, second as string | symbol, spec, decorator)
  }

  return Object.defineProperty(decorate, SPEC, { value: spec })
}

/**
 * @description A class decorator adding `rule` to the class's own rules, in both forms; decorators apply bottom-up, so
 * each is put first to keep the order written. Anything but a class throws `TypeFailure`.
 */
export const ruleDecorator = (decorator: string, rule: ClassRule) => (target: unknown, context?: unknown): void => {
  if (isFieldContext(context)) {
    if (context.kind !== 'class') throw new TypeFailure({ message: `${ decorator } takes a class` })

    ownRules(context.metadata).unshift(rule)

    return
  }

  if (typeof target !== 'function' || context !== undefined) throw new TypeFailure({ message: `${ decorator } takes a class` })

  ownRules(target as Holder).unshift(rule)
}

const ownRules = (holder: Holder): ClassRule[] => {
  if (!Object.hasOwn(holder, RULES)) holder[RULES] = []

  return holder[RULES] as ClassRule[]
}

const metadataOf = (constructor: object): Holder | undefined => {
  const key = (Symbol as MetadataHolder).metadata

  return key === undefined ? undefined : (constructor as Record<symbol, Holder | undefined>)[key]
}

/**
 * @description Gives a class made by `Schema` the fields it copies.
 */
export const defineFields = (Class: object, fields: Iterable<[string, Spec]>): void => {
  const own = ownFields(Class)

  for (const [key, spec] of fields)
    own.set(key, spec)
}

const knownRules = new WeakMap<object, readonly ClassRule[]>()

/**
 * @description The chain of a class, its farthest parent first.
 */
const chainOf = (Class: SchemaClass<unknown>): object[] => {
  const chain: object[] = []

  for (let current: unknown = Class; typeof current === 'function' && current !== Function.prototype; current = Object.getPrototypeOf(current)) {
    chain.unshift(current)
  }

  return chain
}

/**
 * @description The `Schema.Check` rules of a class: its parents' first, then its own, each in the order written.
 */
export const rulesOf = (Class: SchemaClass<unknown>): readonly ClassRule[] => {
  const cached = knownRules.get(Class)

  if (cached) return cached

  const rules = chainOf(Class).flatMap(constructor => {
    const metadata = metadataOf(constructor)

    return [
      ...Object.hasOwn(constructor, RULES) ? (constructor as Holder)[RULES] as ClassRule[] : [],
      ...metadata && Object.hasOwn(metadata, RULES) ? metadata[RULES] as ClassRule[] : [],
    ]
  })

  knownRules.set(Class, rules)

  return rules
}

const ownOf = (constructor: object): Fields[] => {
  const found: Fields[] = []
  const metadata = metadataOf(constructor)

  if (Object.hasOwn(constructor, FIELDS)) found.push((constructor as Holder)[FIELDS] as Fields)
  if (metadata && Object.hasOwn(metadata, FIELDS)) found.push(metadata[FIELDS] as Fields)

  return found
}

/**
 * @description The fields of a class: its parents' first, then its own, a field it declares again keeping its place.
 */
export const fieldsOf = (Class: SchemaClass<unknown>): ReadonlyMap<string, Spec> => {
  const cached = known.get(Class)

  if (cached) return cached

  const fields = new Map<string, Spec>()

  chainOf(Class)
    .flatMap(ownOf)
    .forEach(own => own.forEach((spec, key) => fields.set(key, spec)))

  known.set(Class, fields)

  return fields
}
