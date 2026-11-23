import type { Combine } from '@ts-foundation/core/types'
import type {
  OpenApiDocumentArgs,
  OpenApiOperation,
  OpenApiResponse,
  OpenApiStatus,
} from '@ts-foundation/openapi'

/**
 * @description What the app adds to its documents, as `OpenApi.document` takes it: `envelope` wraps every response,
 * `responses` are those every route can give, `schemas` the classes they refer to; `version_header` names the header
 * the app reads a route's version from, documented on the operations of a version's document.
 */
export type DocsForRootArgs = Combine<
  & Pick<
    OpenApiDocumentArgs,
    | 'envelope'
    | 'responses'
    | 'schemas'
    | 'servers'
    | 'tags'
  >
  & {

    /** @description The header the app reads a route's version from, documented on a version's operations. */
    version_header?: string
  }
>

/**
 * @description An operation of a route with the versions it answers: `versions` those its `@Version` names, none for a
 * route without one; `neutral` for `VERSION_NEUTRAL`, answering every version.
 */
export type DocsRoute = {

  /** @description The route answers every version (`VERSION_NEUTRAL`). */
  neutral: boolean

  /** @description The route as an operation of a document. */
  operation: OpenApiOperation

  /** @description The versions its `@Version`, or its controller's, names; none for a route without one. */
  versions: readonly string[]
}

export type DocsOperationOptions = Pick<
  OpenApiOperation,
  | 'body_media_type'
  | 'deprecated'
  | 'description'
  | 'operation_id'
  | 'summary'
  | 'tags'
>

/**
 * @description A response of a route: `status` the route's own when left out (`@HttpCode`, 201 for `POST`, 200).
 */
export type DocsResponseOptions = Combine<
  & OpenApiResponse
  & {

    /** @description The status it is given for; the route's own when left out (`@HttpCode`, 201 for `POST`, 200). */
    status?: OpenApiStatus
  }
>

/**
 * @description The docs page: its HTML and the Content Security Policy to send it with.
 */
export type DocsPage = {
  html: string
  policy: string
}
