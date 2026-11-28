import type { Combine } from '@ts-foundation/core/types'
import type {
  OpenApiDocumentArgs,
  OpenApiOperation,
  OpenApiResponse,
  OpenApiResponses,
} from '@ts-foundation/openapi'
import type { JsonSchema } from '@ts-foundation/schema'

/**
 * @description What the app adds to its documents, as `OpenApi.document` takes it: `envelope` wraps every response,
 * `responses` are those every route can give, `schemas` the classes they refer to; `version_header` names the header
 * the app reads a route's version from, documented on the operations of a version's document; `error` is the body of
 * the error answers a route lists in `Docs.Route({ errors })`.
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

    /** @description The body of every error answer a route lists in `errors`; none documented without it. */
    error?: JsonSchema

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
 * @description How `Docs.Route` documents a route: what `OpenApiOperation` names it by, its answer and its errors.
 */
export type DocsRouteOptions = Combine<
  & DocsOperationOptions
  & {

    /**
     * @description The errors the route answers with, by status, each with what it means; their body is the app's
     * error, `DocsModule.forRoot({ error })`.
     */
    errors?: Readonly<Partial<Record<number, string>>>

    /**
     * @description The class the route answers with at its own status (`@HttpCode`, 201 for `POST`, 200),
     * `[Class]` for an array of it; any data when left out.
     */
    response?: OpenApiResponse['of']

    /**
     * @description Any other answer by status, with a body of its own: a second success, or an error whose body is not
     * the app's error; it wins over `response` and `errors` for the same status.
     */
    responses?: OpenApiResponses
  }
>

/**
 * @description The docs page: its HTML and the Content Security Policy to send it with.
 */
export type DocsPage = {
  html: string
  policy: string
}
