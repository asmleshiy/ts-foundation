import { TypeFailure } from '@ts-foundation/core/exceptions'
import {
  FieldInfo,
  Schema,
  SchemaClass,
} from '@ts-foundation/schema'

/**
 * @description The optional group a value field belongs to: its property path, and the variables it reads.
 */
export type LeafGroup = {
  keys: string[]
  path: string
}

/**
 * @description A value field: the variable it reads as `key`, its property path as `path`, its path in the input
 * `assemble` builds as `input_path` (its group's path, then its variable), the field as `info`, and the nearest
 * optional group holding it as `group`.
 */
export type Leaf = {
  group?: LeafGroup
  info: FieldInfo
  input_path: string
  key: string
  path: string
}

/**
 * @description A `Field.Object` field: the fields of its class, read from the same environment.
 */
export type Group = {
  nodes: ConfigNode[]
  optional: boolean
  path: string
  property: string
}

export type ConfigNode = Group | Leaf

export type Assembled = {
  set: boolean
  value: Record<string, unknown>
}

const DECORATOR = 'Config.register'

const VARIABLE_NAME = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/

type VariableNamesArgs = {
  infos: readonly FieldInfo[]
  of: SchemaClass<unknown>
}

const pathOf = (parent: string, key: string): string => parent === '' ? key : `${ parent }.${ key }`

/**
 * @description The aliases of a class's value fields that are no variable name in upper snake case, `TypeFailure`
 * naming them all.
 */
const checkVariableNames = ({ infos, of }: VariableNamesArgs): void => {
  const misnamed = infos
    .filter(({ of: held }) => !held)
    .map(({ options }) => options.alias)
    .filter((alias): alias is string => typeof alias === 'string' && alias !== '' && !VARIABLE_NAME.test(alias))

  if (misnamed.length === 0) return

  throw new TypeFailure({ message: `${ DECORATOR }: ${ of.name } must name its variables in upper snake case: ${ misnamed.join(', ') }` })
}

/**
 * @description The fields of a config class as a tree, checked: a value field names its variable with a non-empty
 * `alias` in upper snake case, unique in its class, and its `example` is a value it takes; a group takes no `alias`; a
 * class does not hold itself. Else `TypeFailure`.
 */
export const treeOf = (of: SchemaClass<unknown>, parent: string = '', holding: ReadonlySet<unknown> = new Set()): ConfigNode[] => {
  if (holding.has(of)) throw new TypeFailure({ message: `${ DECORATOR }: ${ of.name } holds itself` })

  const aliases = new Set<string>()
  const infos = Schema.describe({ of })

  checkVariableNames({ infos, of })

  return infos.map((info): ConfigNode => {
    const { key, of: held, options } = info
    const path = pathOf(parent, key)
    const { alias, example, optional } = options

    if (held) {
      if (alias !== undefined) {
        throw new TypeFailure({ message: `${ DECORATOR }: the group ${ of.name }.${ key } takes no alias; Field.Json reads an object from one variable` })
      }

      const nodes = treeOf(held, path, new Set([...holding, of]))

      if (optional) {
        const leaves = leavesOf(nodes)
        const group = {
          keys: leaves.map(leaf => leaf.key),
          path,
        }

        leaves.forEach(leaf => {
          leaf.group ??= group
        })
      }

      return {
        nodes,
        optional: optional === true,
        path,
        property: key,
      }
    }

    if (typeof alias !== 'string' || alias === '') {
      throw new TypeFailure({ message: `${ DECORATOR }: ${ of.name }.${ key } needs an alias, the variable it reads` })
    }

    if (aliases.has(alias)) {
      throw new TypeFailure({ message: `${ DECORATOR }: ${ of.name } reads ${ alias } twice` })
    }

    aliases.add(alias)

    if (example !== undefined) {
      try {
        info.serializer.decode(example)
      }
      catch {
        throw new TypeFailure({ message: `${ DECORATOR }: the example of ${ of.name }.${ key } is not a value it takes` })
      }
    }

    return {
      info,
      input_path: pathOf(parent, alias),
      key: alias,
      path,
    }
  })
}

/**
 * @description The input of a config from a flat source: a value field under its variable, a group under its
 * property, an optional group left out when none of its variables is set.
 */
export const assemble = (nodes: readonly ConfigNode[], source: Readonly<Record<string, string | undefined>>): Assembled => {
  const value: Record<string, unknown> = {}

  let set = false

  nodes.forEach(node => {
    if ('key' in node) {
      const given = source[node.key]

      if (given === undefined) return

      value[node.key] = given
      set = true

      return
    }

    const nested = assemble(node.nodes, source)

    if (nested.set) set = true
    if (nested.set || !node.optional) value[node.property] = nested.value
  })

  return {
    set,
    value,
  }
}

/**
 * @description The value fields of a tree, at any depth.
 */
export const leavesOf = (nodes: readonly ConfigNode[]): Leaf[] =>
  nodes.flatMap(node => 'key' in node ? [node] : leavesOf(node.nodes))

/**
 * @description An issue's path, by input key, as its variable: `db.DB_HOST` as `DB_HOST`, `SETTINGS.theme` under a
 * variable holding JSON as itself.
 */
export const variableOf = (leaves: readonly Leaf[], path: string): string => {
  const leaf = leaves.find(({ input_path }) => path === input_path
    || path.startsWith(`${ input_path }.`)
    || path.startsWith(`${ input_path }[`))

  return leaf ? `${ leaf.key }${ path.slice(leaf.input_path.length) }` : path
}
