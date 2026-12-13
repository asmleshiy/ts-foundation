import { STATUS_CODES } from 'node:http'

import { TypeFailure } from '@ts-foundation/core/exceptions'
import { Combine } from '@ts-foundation/core/types'
import { isStandardSchema } from '@ts-foundation/core/utils'
import {
  FieldInfo,
  JsonSchema,
  Schema,
  SchemaClass,
  StandardSchema,
} from '@ts-foundation/schema'

import {
  OpenApiDocument,
  OpenApiDocumentArgs,
  OpenApiEnvelopeArgs,
  OpenApiHeader,
  OpenApiMethod,
  OpenApiObject,
  OpenApiOperation,
  OpenApiPageArgs,
  OpenApiParametersSchema,
  OpenApiResponse,
  OpenApiResponses,
  OpenApiSchema,
  OpenApiSchemaOptions,
  OpenApiStatus,
} from './types'

type OpenApiApi = {

  /**
   * @description An OpenAPI 3.1 document built from operations given as plain data. A `:name` segment of a path is
   * written `{name}`; a class given as `body` or a response's `of`, or a `Schema.standard` of one, is referred to under
   * `components.schemas`, as `Schema.openapi` names it; a Standard Schema is written in place by its library's JSON
   * Schema, a request's input and a response's output, or `json_schema`, and under the components when given a `name`,
   * which one referring to itself requires. `query`, `params` and `headers` give one parameter per field of a class,
   * named by its alias, required as the field is, or per property of an object schema, required when listed in
   * `required`; a path parameter always; a path's `{name}` none names is documented as a string. A schema whose library
   * gives no JSON Schema, or throws writing one, throws `TypeFailure` naming the operation and the side. The document's
   * `responses` are added to every operation not giving that status, `schemas` adds classes no operation names, and
   * `envelope` wraps the schema of every response with JSON content (`application/json`, `*+json`). A body or a
   * response is JSON unless its media type says otherwise; a response given a media type and no schema documents that
   * content without one, and its `headers` are documented by name. Two operations of one method and path, or a response
   * with both `of` and `schema`, throw `TypeFailure`.
   */
  document: (args: OpenApiDocumentArgs) => OpenApiDocument

  /**
   * @description The HTML of a Scalar API reference reading the document from `url`, or letting its reader choose among
   * `sources`, one of the two given or it throws `TypeFailure`; `nonce` lets a Content Security Policy allow its
   * scripts.
   */
  page: (args: OpenApiPageArgs) => string
}

type Place = 'header' | 'path' | 'query'

type Side = 'input' | 'output'

type ParametersArgs = {
  of: OpenApiParametersSchema | undefined
  place: Place
  where: string
}

type PathParametersArgs = Combine<
  & Pick<OpenApiOperation, 'params' | 'path'>
  & { label: string }
>

type StandardJson = {
  json: JsonSchema
  name?: string
}

type Context = {
  define: (name: string, json: JsonSchema, where: string) => JsonSchema
  envelope: ((args: OpenApiEnvelopeArgs) => JsonSchema) | undefined
  refOf: (Class: SchemaClass<unknown>) => JsonSchema
}

type ContentArgs = {
  context: Context
  of: OpenApiSchema
  side: Side
  where: string
}

type ResponseArgs = {
  context: Context
  label: string
  response: OpenApiResponse
  status: OpenApiStatus
}

type ResponsesArgs = {
  context: Context
  label: string
  responses: OpenApiResponses
}

type OperationArgs = {
  context: Context
  operation: OpenApiOperation
  shared: OpenApiResponses
}

const DOCUMENT = 'OpenApi.document'
const JSON_MEDIA = 'application/json'
const JSON_SUFFIX = '+json'
const METHODS: readonly OpenApiMethod[] = ['delete', 'get', 'head', 'options', 'patch', 'post', 'put']
const NAME = /^[\w.-]+$/
const NOT_IN_NAME = /[^\w.-]/g
const PATH_NAME = /\{([^}]+)\}/g
const ROUTER_NAME = /:(\w+)/g
const SCRIPT = 'https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.77.0'

const ESCAPES: Readonly<Record<string, string>> = {
  '"': '&quot;',
  '&': '&amp;',
  '\'': '&#39;',
  '<': '&lt;',
  '>': '&gt;',
}

const fail = (message: string): never => {
  throw new TypeFailure({ message: `${ DOCUMENT }: ${ message }` })
}

const defined = (value: OpenApiObject): OpenApiObject => Object.fromEntries(Object
  .entries(value)
  .filter(([, entry]) => entry !== undefined))

const VALUE_KEYS: ReadonlySet<string> = new Set(['const', 'default', 'enum', 'examples'])

/**
 * @description `true` for a Standard Schema, an object or a function carrying `~standard`.
 */
const isStandard = (of: unknown): of is StandardSchema => isStandardSchema(of)

const isList = (of: OpenApiResponse['of']): of is readonly [OpenApiSchema] => Array.isArray(of)

const isOptions = (of: unknown): of is OpenApiSchemaOptions => typeof of === 'object'
  && of !== null
  && !isStandard(of)
  && 'schema' in of

/**
 * @description The class a schema is documented as: a class itself, or the one a `Schema.standard` was made from.
 */
const classOf = (of: unknown): SchemaClass<unknown> | undefined => {
  if (isStandard(of)) return Schema.classOf({ of })
  if (typeof of === 'function') return of as SchemaClass<unknown>
  if (isOptions(of) && of.json_schema === undefined && isStandard(of.schema)) {
    return Schema.classOf({ of: of.schema })
  }

  return undefined
}

/**
 * @description Whether a JSON Schema refers to a place in its own document: a `$ref` starting with `#`.
 */
const refersToItself = (json: unknown): boolean => {
  if (Array.isArray(json)) return json.some(refersToItself)
  if (typeof json !== 'object' || json === null) return false

  return Object.entries(json).some(([key, value]) => key === '$ref'
    ? typeof value === 'string' && value.startsWith('#')
    : !VALUE_KEYS.has(key) && refersToItself(value))
}

const messageOf = (error: unknown): string => error instanceof Error ? error.message : String(error)

/**
 * @description The JSON Schema a Standard Schema's library gives for one side, its `$schema` left out.
 */
const libraryJsonOf = (schema: StandardSchema, side: Side, where: string): JsonSchema | never => {
  const write = schema['~standard'].jsonSchema?.[side]

  if (write === undefined) return fail(`${ where }: its library gives no JSON Schema; document it with json_schema`)

  try {
    return { ...write({ target: 'draft-2020-12' }) }
  }
  catch (error) {
    const reason = `its library cannot write its JSON Schema (${ messageOf(error) })`

    return fail(`${ where }: ${ reason }; document it with json_schema`)
  }
}

/**
 * @description The JSON Schema of a Standard Schema, bare or with its options, and the name it is put under.
 */
const standardJsonOf = (of: unknown, side: Side, where: string): StandardJson | never => {
  const { json_schema, name, schema } = isOptions(of) ? of : { schema: of } as Partial<OpenApiSchemaOptions>

  if (!isStandard(schema)) return fail(`${ where } takes a class or a Standard Schema`)

  const json: JsonSchema = json_schema === undefined ? libraryJsonOf(schema, side, where) : { ...json_schema }

  delete json.$schema

  return {
    json,
    name,
  }
}

/**
 * @description The JSON Schema of a body or a response's content: a `$ref` to a class or to a named schema, or the
 * schema itself.
 */
const contentOf = ({ context, of, side, where }: ContentArgs): JsonSchema | never => {
  const Class = classOf(of)

  if (Class !== undefined) return context.refOf(Class)

  const { json, name } = standardJsonOf(of, side, where)

  if (name !== undefined) return context.define(name, json, where)
  if (refersToItself(json)) return fail(`${ where } refers to itself; give it a name`)

  return json
}

const isRequired = ({ options }: FieldInfo): boolean => {
  const { default: missing, fallback, optional, when } = options

  return !optional && missing === undefined && fallback === undefined && !when
}

const classParametersOf = (of: SchemaClass<unknown>, place: Place): OpenApiObject[] => Schema
  .describe({ of })
  .filter(({ options }) => !options.hidden)
  .map(info => {
    const { json, key, options } = info
    const { alias, deprecated, description } = options

    return defined({
      deprecated: deprecated || undefined,
      description,
      in: place,
      name: typeof alias === 'string' ? alias : key,
      required: place === 'path' || isRequired(info) || undefined,
      schema: json,
    })
  })

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object'
  && value !== null
  && !Array.isArray(value)

/**
 * @description One parameter per property of an object schema, required when listed in its `required`.
 */
const schemaParametersOf = ({ of, place, where }: ParametersArgs): OpenApiObject[] | never => {
  const { json } = standardJsonOf(of, 'input', where)
  const { properties, required = [] } = json

  if (!isObject(properties) || !Array.isArray(required)) {
    return fail(`${ where } takes an object schema, one parameter per property`)
  }
  if (refersToItself(properties)) return fail(`${ where } refers to itself, which a parameter cannot`)

  return Object.entries(properties).map(([name, schema]) => {
    const { deprecated, description } = isObject(schema) ? schema : {}

    return defined({
      deprecated: deprecated === true || undefined,
      description: typeof description === 'string' ? description : undefined,
      in: place,
      name,
      required: place === 'path' || required.includes(name) || undefined,
      schema,
    })
  })
}

const parametersOf = (args: ParametersArgs): OpenApiObject[] | never => {
  const { of, place } = args

  if (of === undefined) return []

  const Class = classOf(of)

  return Class === undefined ? schemaParametersOf(args) : classParametersOf(Class, place)
}

const pathParametersOf = ({ label, params, path }: PathParametersArgs): OpenApiObject[] => {
  const documented = parametersOf({
    of: params,
    place: 'path',
    where: `the params of ${ label }`,
  })
  const names = new Set(documented.map(({ name }) => name))

  return [
    ...documented,
    ...[...path.matchAll(PATH_NAME)]
      .map(([, name]) => name as string)
      .filter(name => !names.has(name))
      .map(name => ({
        in: 'path',
        name,
        required: true,
        schema: { type: 'string' },
      })),
  ]
}

const statusOf = (key: string): OpenApiStatus => key === 'default' ? key : Number(key)

const reasonOf = (status: OpenApiStatus): string => (typeof status === 'number' ? STATUS_CODES[status] : undefined)
  ?? 'Response'

const isJson = (media_type: string): boolean => media_type === JSON_MEDIA || media_type.endsWith(JSON_SUFFIX)

const headersOf = (headers: Readonly<Record<string, OpenApiHeader>>): Record<string, OpenApiObject> | undefined => {
  const entries = Object.entries(headers)

  if (entries.length === 0) return undefined

  return Object.fromEntries(entries.map(([name, { description, required, schema }]) => [name, defined({
    description,
    required: required || undefined,
    schema,
  })]))
}

const responseOf = ({ context, label, response, status }: ResponseArgs): OpenApiObject => {
  const { envelope } = context
  const {
    description,
    headers = {},
    media_type,
    of,
    schema,
  } = response
  const media = media_type ?? JSON_MEDIA

  if (of !== undefined && schema !== undefined) fail(`the response ${ status } takes of or schema, not both`)

  const where = `the response ${ status } of ${ label }`
  const content = of === undefined
    ? schema
    : isList(of)
      ? {
        items: contentOf({
          context,
          of: of[0],
          side: 'output',
          where,
        }),
        type: 'array',
      }
      : contentOf({
        context,
        of,
        side: 'output',
        where,
      })

  const wrapped = content !== undefined && envelope && isJson(media)
    ? envelope({
      schema: content,
      status,
    })
    : content

  return defined({
    content: wrapped === undefined && media_type === undefined
      ? undefined
      : { [media]: wrapped === undefined ? {} : { schema: wrapped } },
    description: description ?? reasonOf(status),
    headers: headersOf(headers),
  })
}

const responsesOf = ({ context, label, responses }: ResponsesArgs): Record<string, OpenApiObject> => Object
  .fromEntries(Object
    .entries(responses)
    .filter((entry): entry is [string, OpenApiResponse] => entry[1] !== undefined)
    .map(([key, response]) => [key, responseOf({
      context,
      label,
      response,
      status: statusOf(key),
    })]))

const classesOf = ({ operations, responses = {}, schemas = [] }: OpenApiDocumentArgs): SchemaClass<unknown>[] => {
  const ofResponses = (all: OpenApiResponses): unknown[] => Object
    .values(all)
    .map(response => response?.of)
    .filter(of => of !== undefined)
    .map(of => isList(of) ? of[0] : of)

  return [...new Set([
    ...[
      ...operations.flatMap(({ body, responses: own }) => [...body ? [body] : [], ...ofResponses(own)]),
      ...ofResponses(responses),
    ]
      .map(classOf)
      .filter((Class): Class is SchemaClass<unknown> => Class !== undefined),
    ...schemas,
  ])]
}

const operationOf = ({ context, operation, shared }: OperationArgs): OpenApiObject => {
  const {
    body,
    body_media_type = JSON_MEDIA,
    deprecated,
    description,
    headers,
    operation_id,
    parameters: given = [],
    params,
    path,
    query,
    responses,
    summary,
    tags,
  } = operation
  const label = `${ operation.method.toUpperCase() } ${ path }`
  const parameters = [
    ...pathParametersOf({
      label,
      params,
      path,
    }),
    ...parametersOf({
      of: query,
      place: 'query',
      where: `the query of ${ label }`,
    }),
    ...parametersOf({
      of: headers,
      place: 'header',
      where: `the headers of ${ label }`,
    }),
    ...given,
  ]

  return defined({
    deprecated: deprecated || undefined,
    description,
    operationId: operation_id,
    parameters: parameters.length ? parameters : undefined,
    requestBody: body === undefined
      ? undefined
      : {
        content: {
          [body_media_type]: {
            schema: contentOf({
              context,
              of: body,
              side: 'input',
              where: `the body of ${ label }`,
            }),
          },
        },
        required: true,
      },
    responses: responsesOf({
      context,
      label,
      responses: {
        ...shared,
        ...responses,
      },
    }),
    summary,
    tags: tags?.length ? [...tags] : undefined,
  })
}

const document = (args: OpenApiDocumentArgs): OpenApiDocument => {
  const {
    envelope,
    info,
    operations,
    responses = {},
    servers,
    tags,
  } = args

  if (!Array.isArray(operations)) fail('takes a list of operations')

  const classes = classesOf(args)
  const definitions: Record<string, JsonSchema> = {}
  const written = new Map<string, string>()
  const referred = new Map<string, string>()
  const paths: Record<string, Record<string, OpenApiObject>> = {}

  const context: Context = {
    define: (name, json, where) => {
      if (!NAME.test(name)) fail(`${ where } takes a name made of letters, digits, _, . and -`)

      const text = JSON.stringify(json)
      const known = written.get(name)

      if (known !== undefined && known !== text) fail(`two schemas are named ${ name }`)

      written.set(name, text)
      definitions[name] = json

      return { $ref: `#/components/schemas/${ name }` }
    },
    envelope,
    refOf: Class => {
      const name = Class.name.replace(NOT_IN_NAME, '')

      referred.set(name, Class.name)

      return { $ref: `#/components/schemas/${ name }` }
    },
  }

  operations.forEach(operation => {
    const { method } = operation
    const path = operation.path.replace(ROUTER_NAME, '{$1}')

    if (!METHODS.includes(method)) fail(`${ String(method) } is no HTTP method`)

    const item = paths[path] ?? {}

    if (method in item) fail(`two operations are ${ method } ${ path }`)

    item[method] = operationOf({
      context,
      operation: {
        ...operation,
        path,
      },
      shared: responses,
    })
    paths[path] = item
  })

  const documented = classes.length > 0 || written.size > 0
  const schemas = documented
    ? Schema.openapi({
      definitions,
      schemas: classes,
    }).schemas
    : {}

  referred.forEach((given, name) => {
    if (!(name in schemas)) fail(`${ given } is not among the components`)
  })

  return {
    ...documented ? { components: { schemas } } : {},
    info,
    openapi: '3.1.1',
    paths,
    ...servers?.length ? { servers: [...servers] } : {},
    ...tags?.length ? { tags: [...tags] } : {},
  }
}

const escape = (value: string): string => value.replace(/["&'<>]/g, char => ESCAPES[char] ?? char)

const page = ({
  nonce,
  script = SCRIPT,
  sources = [],
  title,
  url,
}: OpenApiPageArgs): string => {
  if (url === undefined ? sources.length === 0 : sources.length > 0) {
    throw new TypeFailure({ message: 'OpenApi.page takes either url or sources' })
  }

  const attribute = nonce === undefined ? '' : ` nonce="${ escape(nonce) }"`
  const options = JSON
    .stringify(url === undefined ? { sources } : { url })
    .replace(/</g, '\\u003c')

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${ escape(title) }</title>
  </head>
  <body>
    <div id="app"></div>
    <script${ attribute } src="${ escape(script) }"></script>
    <script${ attribute }>Scalar.createApiReference('#app', ${ options })</script>
  </body>
</html>
`
}

/**
 * @description OpenAPI documents of HTTP APIs whose requests and responses are `Field.*` classes or Standard Schemas.
 *
 * `document` builds an OpenAPI 3.1 document from operations given as plain data, `page` the HTML of a Scalar API
 * reference reading it. Hover a member for what it does.
 *
 * @example
 *
 * ```ts
 * const document = OpenApi.document({
 *   info: {
 *     title: 'api',
 *     version: '1.0.0',
 *   },
 *   operations: [
 *     {
 *       body: CreateAccount,
 *       method: 'post',
 *       path: '/accounts/:id',
 *       params: AccountParams,
 *       responses: { 201: { of: Account } },
 *     },
 *   ],
 * })
 *
 * const html = OpenApi.page({
 *   title: 'api',
 *   url: '/docs/openapi.json',
 * })
 * ```
 */
export const OpenApi: Readonly<OpenApiApi> = Object.freeze({
  document,
  page,
})
