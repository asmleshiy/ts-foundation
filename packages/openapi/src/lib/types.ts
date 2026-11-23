import { JsonSchema, SchemaClass } from '@ts-foundation/schema'

/**
 * @description An object of an OpenAPI document, keyed as the OpenAPI specification names them.
 */
export type OpenApiObject = {
  [key: string]: unknown
}

export type OpenApiMethod = 'delete' | 'get' | 'head' | 'options' | 'patch' | 'post' | 'put'

export type OpenApiStatus = number | 'default'

/**
 * @description A header of a response.
 */
export type OpenApiHeader = {

  /** @description What the header carries. */
  description?: string

  /** @description Every response of this status carries it. */
  required?: boolean

  /** @description The JSON Schema of its value. */
  schema: JsonSchema
}

/**
 * @description One response of an operation.
 */
export type OpenApiResponse = {

  /** @description What the response means; the status's reason phrase (`Created`) when left out. */
  description?: string

  /** @description The headers it carries, by name (`location`, `content-disposition`). */
  headers?: Readonly<Record<string, OpenApiHeader>>

  /**
   * @description The media type of its content, `application/json` when left out; given alone, the content is
   * documented without a schema (a page, a file). Only JSON content is wrapped by `envelope`.
   */
  media_type?: string

  /** @description The class of its content, referred to under the components; `[Class]` for an array of it. */
  of?: SchemaClass<unknown> | readonly [SchemaClass<unknown>]

  /** @description The JSON Schema of its content, as is; not with `of`. */
  schema?: JsonSchema
}

export type OpenApiResponses = Partial<Record<OpenApiStatus, OpenApiResponse>>

/**
 * @description One operation of the document.
 */
export type OpenApiOperation = {

  /** @description The class of its request body, documented as required. */
  body?: SchemaClass<unknown>

  /** @description The media type of its body, `application/json` when left out. */
  body_media_type?: string

  /** @description Documented as deprecated. */
  deprecated?: boolean

  /** @description A longer explanation than `summary`, markdown allowed. */
  description?: string

  /** @description A class of the request headers, one header parameter per field. */
  headers?: SchemaClass<unknown>

  /** @description The HTTP method. */
  method: OpenApiMethod

  /** @description A unique name of the operation, for generated clients. */
  operation_id?: string

  /** @description OpenAPI parameter objects added after those of the classes. */
  parameters?: readonly OpenApiObject[]

  /** @description A class of the path parameters, every one required; a path name no field names is a string. */
  params?: SchemaClass<unknown>

  /** @description The path, with `:name` or `{name}` segments. */
  path: string

  /** @description A class of the query, one parameter per field, required as the field is. */
  query?: SchemaClass<unknown>

  /** @description Its responses by status, or `default`. */
  responses: OpenApiResponses

  /** @description A short title of the operation. */
  summary?: string

  /** @description The groups it is listed under. */
  tags?: readonly string[]
}

export type OpenApiInfo = {

  /** @description What the API does, markdown allowed. */
  description?: string

  /** @description The API's name. */
  title: string

  /** @description The API's version, not the OpenAPI one. */
  version: string
}

export type OpenApiServer = {

  /** @description What the server is (`production`). */
  description?: string

  /** @description Its base URL. */
  url: string
}

export type OpenApiTag = {

  /** @description What the group holds. */
  description?: string

  /** @description The name operations list in `tags`. */
  name: string
}

/**
 * @description What `envelope` wraps.
 */
export type OpenApiEnvelopeArgs = {

  /** @description The schema of a response's JSON content. */
  schema: JsonSchema

  /** @description The response's status, or `default`. */
  status: OpenApiStatus
}

/**
 * @description The args of `OpenApi.document`.
 */
export type OpenApiDocumentArgs = {

  /** @description Wraps the schema of every response with JSON content (`application/json`, `*+json`). */
  envelope?: (args: OpenApiEnvelopeArgs) => JsonSchema

  /** @description The API's name, version and description. */
  info: OpenApiInfo

  /** @description The operations to document. */
  operations: readonly OpenApiOperation[]

  /** @description Responses added to every operation not giving that status (the errors every route can give). */
  responses?: OpenApiResponses

  /** @description Classes put under the components that no operation names. */
  schemas?: readonly SchemaClass<unknown>[]

  /** @description The servers the API is reached at. */
  servers?: readonly OpenApiServer[]

  /** @description The groups operations are listed under, with their descriptions. */
  tags?: readonly OpenApiTag[]
}

export type OpenApiDocument = {
  components?: {
    schemas: Record<string, JsonSchema>
  }
  info: OpenApiInfo
  openapi: string
  paths: Record<string, Record<string, OpenApiObject>>
  servers?: OpenApiServer[]
  tags?: OpenApiTag[]
}

/**
 * @description One document a page lists.
 */
export type OpenApiPageSource = {

  /** @description Opens this document first; the first source when none is marked. */
  default?: boolean

  /** @description Its name in the page's URL. */
  slug?: string

  /** @description Its name in the page's document selector. */
  title: string

  /** @description Where the page reads the document. */
  url: string
}

/**
 * @description The args of `OpenApi.page`: `url` or `sources`, one of the two.
 */
export type OpenApiPageArgs = {

  /** @description Put on both scripts, for a Content Security Policy allowing scripts by nonce. */
  nonce?: string

  /** @description The URL of the Scalar API reference script in place of the pinned one. */
  script?: string

  /** @description Several documents for the reader to choose from; not with `url`. */
  sources?: readonly OpenApiPageSource[]

  /** @description The page's title. */
  title: string

  /** @description Where the page reads its one document; not with `sources`. */
  url?: string
}
