import { FieldInfo, JsonSchema } from '@ts-foundation/schema'

import { Leaf } from './tree'
import { ConfigReader, ConfigVariable } from './types'

/**
 * @description A config field reading a variable, as `variables` gathers them.
 */
export type Reading = {
  config: string
  leaf: Leaf
  scope: string | undefined
}

const FORMATS: Readonly<Record<string, string>> = {
  'date-time': '2026-01-01T00:00:00.000Z',
  email: 'user@example.com',
  uri: 'https://example.com',
  uuid: '00000000-0000-4000-8000-000000000000',
}

const HEADERS = ['Variable', 'Type', 'Required', 'Default', 'Description', 'Read by']

const isRequired = ({ options }: FieldInfo): boolean => {
  const { default: missing, fallback, optional, when } = options

  return !optional && missing === undefined && fallback === undefined && !when
}

/**
 * @description The schema a value is described by: a nullable one without its `null`.
 */
const baseOf = (json: JsonSchema): JsonSchema => {
  const { anyOf } = json

  return Array.isArray(anyOf) ? anyOf[0] as JsonSchema : json
}

const typeNameOf = (json: JsonSchema): string | undefined => {
  const { type } = json

  if (Array.isArray(type)) return type.find((name): name is string => name !== 'null')

  return typeof type === 'string' ? type : undefined
}

/**
 * @description The type of a field as a variable: `json`, the enum's values, a type with its format, or `any`.
 */
export const typeOf = ({ json, kind }: FieldInfo): string => {
  const base = baseOf(json)

  if (kind === 'Field.Json') return 'json'
  if (Array.isArray(base.enum)) return base.enum.map(String).join(' | ')

  const name = typeNameOf(base) ?? 'any'

  return typeof base.format === 'string' ? `${ name } (${ base.format })` : name
}

/**
 * @description A value as a variable holds it: a string as it is, anything else as JSON.
 */
const textOf = (value: unknown): string => typeof value === 'string' ? value : JSON.stringify(value)

const stringOf = ({ format, maxLength, minLength, pattern }: JsonSchema): string => {
  if (typeof format === 'string' && FORMATS[format]) return FORMATS[format]
  if (typeof pattern === 'string') return `<matches ${ pattern }>`

  const text = 'example'.padEnd(typeof minLength === 'number' ? minLength : 0, 'x')

  return typeof maxLength === 'number' ? text.slice(0, maxLength) : text
}

const numberOf = ({ maximum, minimum, multipleOf }: JsonSchema): number => {
  let value = typeof minimum === 'number' ? minimum : 0

  if (typeof maximum === 'number' && value > maximum) value = maximum
  if (typeof multipleOf === 'number') value = Math.ceil(value / multipleOf) * multipleOf

  return value
}

/**
 * @description A value made from a JSON Schema: its first example or its default, an enum's first value, a value of
 * its type within its constraints, a JSON text for a `Json` field; `<value>` when the schema says too little.
 */
export const generated = (json: JsonSchema): unknown => {
  const base = baseOf(json)

  if (Array.isArray(json.examples)) return json.examples[0]
  if (json.default !== undefined) return json.default
  if (Array.isArray(base.enum)) return base.enum[0]
  if (base.contentSchema) return JSON.stringify(generated(base.contentSchema as JsonSchema))

  switch (typeNameOf(base)) {
    case 'string':
      return stringOf(base)
    case 'integer':
    case 'number':
      return numberOf(base)
    case 'boolean':
      return false
    case 'array':
      return [generated((base.items ?? {}) as JsonSchema)]
    case 'object':
      return Object.fromEntries(Object
        .entries((base.properties ?? {}) as Record<string, JsonSchema>)
        .map(([key, property]) => [key, generated(property)]))
    default:
      return '<value>'
  }
}

/**
 * @description A default given as a value, as a variable holds it; none for a secret or a factory, which the field's
 * JSON Schema leaves out.
 */
const defaultOf = ({ json }: FieldInfo): string | undefined => json.default === undefined ? undefined : textOf(json.default)

/**
 * @description The field's example, its default or a value made from its type, as its JSON Schema gives them. A
 * secret, whose JSON Schema holds neither, shows only an `example` given to it, as the field encodes it, else
 * `<secret>`: an example is written to be read, never a value in use.
 */
const exampleOf = (info: FieldInfo): string => {
  const { example, secret } = info.options

  if (!secret) return textOf(generated(info.json))
  if (example === undefined) return '<secret>'

  return textOf(info.serializer.encode(example))
}

const readerOf = ({ config, leaf, scope }: Reading): ConfigReader => {
  const required = isRequired(leaf.info)

  return {
    config,
    field: leaf.path,
    required,
    ...scope === undefined ? {} : { scope },
    type: typeOf(leaf.info),
    ...required && leaf.group ? { with: leaf.group.keys } : {},
  }
}

const differ = (reader: ConfigReader, first: ConfigReader): boolean =>
  reader.type !== first.type || reader.required !== first.required || Boolean(reader.with) !== Boolean(first.with)

/**
 * @description The variables the readings read, each once, sorted.
 */
export const variablesOf = (readings: readonly Reading[]): ConfigVariable[] => {
  const byKey = new Map<string, Reading[]>()

  readings.forEach(reading => byKey.set(reading.leaf.key, [...byKey.get(reading.leaf.key) ?? [], reading]))

  return [...byKey]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, found]): ConfigVariable => {
      const [first] = found as [Reading, ...Reading[]]
      const readers = found.map(readerOf)
      const [reader] = readers as [ConfigReader, ...ConfigReader[]]
      const { description } = first.leaf.info.options
      const fallback = defaultOf(first.leaf.info)
      const { group } = first.leaf

      return {
        conflict: readers.some(other => differ(other, reader)),
        ...fallback === undefined ? {} : { default: fallback },
        ...description === undefined ? {} : { description },
        example: exampleOf(first.leaf.info),
        ...group ? { group: `${ first.config }.${ group.path }` } : {},
        key,
        readers,
        required: reader.required,
        secret: found.some(({ leaf }) => leaf.info.options.secret === true),
        type: reader.type,
        ...reader.with ? { with: reader.with } : {},
      }
    })
}

/**
 * @description A value for a `.env` line, quoted when it holds spaces, `#`, quotes or `\`, so dotenv reads it back as
 * it is: in single quotes, which dotenv takes literally (a JSON text included), else in backticks for a value holding
 * `'`, else in double quotes, which dotenv cannot read back exactly for a value holding all three kinds of quote.
 */
const envValueOf = (text: string): string => {
  if (!(/[\s#"'`\\]/).test(text)) return text
  if (!text.includes('\'')) return `'${ text }'`
  if (!text.includes('`')) return `\`${ text }\``

  return JSON.stringify(text)
}

const lineOf = ({ conflict, example, key }: ConfigVariable, commented: boolean): string =>
  `${ commented ? '# ' : '' }${ key }=${ envValueOf(example) }${ conflict ? '  # read differently, see the variables' : '' }`

/**
 * @description A `.env` text of the variables: required ones set, optional ones commented out, an optional group's
 * under a heading of its own, commented out together.
 */
export const exampleOfAll = (variables: readonly ConfigVariable[]): string => {
  const plain = variables.filter(({ group }) => group === undefined)
  const groups = new Map<string, ConfigVariable[]>()

  variables
    .filter(({ group }) => group !== undefined)
    .forEach(variable => groups.set(variable.group as string, [...groups.get(variable.group as string) ?? [], variable]))

  const blocks = [
    plain.map(variable => lineOf(variable, !variable.required)),
    ...[...groups]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([group, held]) => [
        `# ${ group } (optional): set all of these, or none`,
        ...held.map(variable => lineOf(variable, true)),
      ]),
  ].filter(block => block.length > 0)

  return blocks.map(block => `${ block.join('\n') }\n`).join('\n')
}

const escape = (text: string): string => text.replaceAll('|', '\\|')

const requiredCellOf = ({ required, with: keys }: ConfigVariable): string => {
  if (!required) return 'no'

  return keys ? `with ${ keys.map(key => `\`${ key }\``).join(', ') }` : 'yes'
}

const rowOf = (variable: ConfigVariable): string[] => [
  `${ variable.key }${ variable.conflict ? ' ⚠' : '' }`,
  variable.conflict ? 'conflicting, see below' : escape(`${ variable.type }${ variable.secret ? ', secret' : '' }`),
  requiredCellOf(variable),
  variable.default === undefined ? '' : `\`${ escape(variable.default) }\``,
  escape(variable.description ?? ''),
  variable.readers.map(({ config, field, scope }) => `${ config }.${ field }${ scope === undefined ? '' : ` (${ scope })` }`).join(', '),
]

const tableOf = (rows: readonly string[][]): string => {
  const widths = HEADERS.map((header, column) => Math.max(header.length, ...rows.map(row => (row[column] ?? '').length)))
  const lineOf = (cells: readonly string[]): string => `| ${ cells.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join(' | ') } |`

  return [
    lineOf(HEADERS),
    `|${ widths.map(width => '-'.repeat(width + 2)).join('|') }|`,
    ...rows.map(lineOf),
  ].join('\n')
}

const conflictsOf = (variables: readonly ConfigVariable[]): string[] => variables
  .filter(({ conflict }) => conflict)
  .map(({ key, readers }) => [
    `**${ key }** is read differently:`,
    ...readers.map(({ config, field, required, scope, type }) =>
      `- ${ config }.${ field }${ scope === undefined ? '' : ` (${ scope })` }: ${ escape(type) }, ${ required ? 'required' : 'optional' }`),
  ].join('\n'))

/**
 * @description The variables as a markdown table, the conflicts explained below it, then an Example section unless
 * `example` is false.
 */
export const markdownOf = (variables: readonly ConfigVariable[], example: boolean): string => [
  tableOf(variables.map(rowOf)),
  ...conflictsOf(variables),
  ...example ? [`## Example\n\n\`\`\`dotenv\n${ exampleOfAll(variables) }\`\`\``] : [],
].join('\n\n') + '\n'
