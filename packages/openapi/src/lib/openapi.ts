import { STATUS_CODES } from 'node:http'

import { TypeFailure } from '@ts-foundation/core/exceptions'
import {
  FieldInfo,
  JsonSchema,
  Schema,
  SchemaClass,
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
  OpenApiResponse,
  OpenApiResponses,
  OpenApiStatus,
} from './types'

type OpenApiApi = {
  document: (args: OpenApiDocumentArgs) => OpenApiDocument
  page: (args: OpenApiPageArgs) => string
}

type Place = 'header' | 'path' | 'query'

type ParametersArgs = {
  of: SchemaClass<unknown> | undefined
  place: Place
}

type Context = {
  envelope: ((args: OpenApiEnvelopeArgs) => JsonSchema) | undefined
  refOf: (Class: SchemaClass<unknown>) => JsonSchema
}

type ResponseArgs = {
  context: Context
  response: OpenApiResponse
  status: OpenApiStatus
}

type ResponsesArgs = {
  context: Context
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

const isList = (of: OpenApiResponse['of']): of is readonly [SchemaClass<unknown>] => Array.isArray(of)

const isRequired = ({ options }: FieldInfo): boolean => {
  const { default: missing, fallback, optional, when } = options

  return !optional && missing === undefined && fallback === undefined && !when
}

const parametersOf = ({ of, place }: ParametersArgs): OpenApiObject[] => of === undefined
  ? []
  : Schema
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

const pathParametersOf = ({ params, path }: Pick<OpenApiOperation, 'params' | 'path'>): OpenApiObject[] => {
  const documented = parametersOf({
    of: params,
    place: 'path',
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

const responseOf = ({ context, response, status }: ResponseArgs): OpenApiObject => {
  const { envelope, refOf } = context
  const {
    description,
    headers = {},
    media_type,
    of,
    schema,
  } = response
  const media = media_type ?? JSON_MEDIA

  if (of !== undefined && schema !== undefined) fail(`the response ${ status } takes of or schema, not both`)

  const content = of === undefined
    ? schema
    : isList(of)
      ? {
        items: refOf(of[0]),
        type: 'array',
      }
      : refOf(of)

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

const responsesOf = ({ context, responses }: ResponsesArgs): Record<string, OpenApiObject> => Object.fromEntries(Object
  .entries(responses)
  .filter((entry): entry is [string, OpenApiResponse] => entry[1] !== undefined)
  .map(([key, response]) => [key, responseOf({
    context,
    response,
    status: statusOf(key),
  })]))

const classesOf = ({ operations, responses = {}, schemas = [] }: OpenApiDocumentArgs): SchemaClass<unknown>[] => {
  const ofResponses = (all: OpenApiResponses): SchemaClass<unknown>[] => Object
    .values(all)
    .map(response => response?.of)
    .filter(of => of !== undefined)
    .map(of => isList(of) ? of[0] : of)

  return [...new Set([
    ...operations.flatMap(({ body, responses: own }) => [...body ? [body] : [], ...ofResponses(own)]),
    ...ofResponses(responses),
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
  const parameters = [
    ...pathParametersOf({
      params,
      path,
    }),
    ...parametersOf({
      of: query,
      place: 'query',
    }),
    ...parametersOf({
      of: headers,
      place: 'header',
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
        content: { [body_media_type]: { schema: context.refOf(body) } },
        required: true,
      },
    responses: responsesOf({
      context,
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
  const schemas = classes.length ? Schema.openapi({ schemas: classes }).schemas : {}
  const paths: Record<string, Record<string, OpenApiObject>> = {}

  const context: Context = {
    envelope,
    refOf: Class => {
      const name = Class.name.replace(NOT_IN_NAME, '')

      if (!(name in schemas)) fail(`${ Class.name } is not among the components`)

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

  return {
    ...classes.length ? { components: { schemas } } : {},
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
 * @description OpenAPI documents of HTTP APIs whose requests and responses are `Field.*` classes.
 *
 * `document` builds an OpenAPI 3.1 document from operations given as plain data. A `:name` segment of a path is
 * written `{name}`; `body` and every response's `of` are referred to under `components.schemas`, as `Schema.openapi`
 * names them; `query`, `params` and `headers` give one parameter per field, named by its alias, required as the field
 * is, a path parameter always; a path's `{name}` no field names is documented as a string. The document's `responses`
 * are added to every operation not giving that status, `schemas` adds classes no operation names, and `envelope` wraps
 * the schema of every response with JSON content (`application/json`, `*+json`). A body or a response is JSON unless
 * its media type says otherwise; a response given a media type and no schema documents that content without one, and
 * its `headers` are documented by name. Two operations of one method and path, or a response with both `of` and
 * `schema`, throw `TypeFailure`.
 *
 * `page` gives the HTML of a Scalar API reference reading the document from `url`, or letting its reader choose
 * among `sources`, one of the two given or it throws `TypeFailure`; `nonce` lets a Content Security Policy allow its
 * scripts.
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
