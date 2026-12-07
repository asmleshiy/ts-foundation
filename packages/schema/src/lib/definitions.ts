import { TypeFailure } from '@ts-foundation/core/exceptions'

import { JsonSchema } from './types'

/**
 * @description Named JSON Schemas, each referring to the others, and to itself, as `{ $ref: <name> }`: the form
 * `Refs.define` writes into a document.
 */
export type Definitions = Record<string, JsonSchema>

const NAME = /^[\w.-]+$/
const DEFS_KEYS = ['$defs', 'definitions'] as const
const VALUE_KEYS: ReadonlySet<string> = new Set(['const', 'default', 'enum', 'examples'])

/**
 * @description Whether a name is made of letters, digits, `_`, `.` and `-`, as the name of a definition must be.
 */
export const isDefinitionName = (name: unknown): name is string => typeof name === 'string' && NAME.test(name)

const decodePointer = (segment: string): string => decodeURIComponent(segment)
  .replaceAll('~1', '/')
  .replaceAll('~0', '~')

/**
 * @description A copy of a JSON Schema with each `$ref` that `replace` maps swapped for what it gives, the keys beside
 * it kept; values (`const`, `default`, `enum`, `examples`) copied as they are.
 */
export const mapRefs = (json: unknown, replace: (ref: string) => JsonSchema | undefined): unknown => {
  if (Array.isArray(json)) return json.map(item => mapRefs(item, replace))
  if (typeof json !== 'object' || json === null) return json

  const copy: JsonSchema = {}

  Object.entries(json).forEach(([key, value]) => {
    copy[key] = VALUE_KEYS.has(key) ? value : mapRefs(value, replace)
  })

  if (typeof copy.$ref !== 'string') return copy

  const replaced = replace(copy.$ref)

  if (replaced === undefined) return copy

  delete copy.$ref

  return {
    ...copy,
    ...replaced,
  }
}

/**
 * @description Whether a JSON Schema refers to a place in its own document: a `$ref` starting with `#`.
 */
export const refersToItself = (json: JsonSchema): boolean => {
  let found = false

  mapRefs(json, ref => {
    if (ref.startsWith('#')) found = true

    return undefined
  })

  return found
}

/**
 * @description A JSON Schema as definitions under `name`: the schema itself under `name`, each of its `$defs` (or
 * `definitions`) as `<name>.<key>`, every `$ref` to its root or to one of them rewritten to that name. A `$ref` to any
 * other place in the document throws `TypeFailure`.
 */
export const definitionsOf = (decorator: string, name: string, json: JsonSchema): Definitions | never => {
  const root: JsonSchema = { ...json }
  const locals = new Map<string, string>()
  const sources: [string, unknown][] = []

  DEFS_KEYS.forEach(defsKey => {
    const defs = root[defsKey]

    delete root[defsKey]

    if (typeof defs !== 'object' || defs === null) return

    Object.entries(defs).forEach(([key, value]) => {
      const local = `${ name }.${ key }`

      if (!isDefinitionName(local)) {
        throw new TypeFailure({ message: `${ decorator }: the definition ${ key } of ${ name } is not a valid name` })
      }

      locals.set(`#/${ defsKey }/${ key }`, local)
      sources.push([local, value])
    })
  })

  const rewrite = (ref: string): JsonSchema | undefined => {
    if (!ref.startsWith('#')) return undefined
    if (ref === '#' || ref === '#/') return { $ref: name }

    const [, defsKey, key, ...rest] = ref.split('/')
    const local = rest.length ? undefined : locals.get(`#/${ defsKey }/${ decodePointer(key ?? '') }`)

    if (local === undefined) {
      const reason = `${ name } refers to ${ ref }, which is not one of its definitions`

      throw new TypeFailure({ message: `${ decorator }: ${ reason }` })
    }

    return { $ref: local }
  }

  const definitions: Definitions = { [name]: mapRefs(root, rewrite) as JsonSchema }

  sources.forEach(([local, value]) => {
    definitions[local] = mapRefs(value, rewrite) as JsonSchema
  })

  return definitions
}
