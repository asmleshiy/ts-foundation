import type { CustomDecorator } from '@nestjs/common'
import { SetMetadata } from '@nestjs/common'

import { DOCS_EXCLUDE_METADATA, DOCS_ROUTE_METADATA } from '../const/docs.const'
import type { DocsRouteOptions } from '../types/docs.types'

const Exclude = (): CustomDecorator => SetMetadata(DOCS_EXCLUDE_METADATA, true)

const Route = (options: DocsRouteOptions): CustomDecorator => SetMetadata(DOCS_ROUTE_METADATA, options)

/**
 * @description Documents a route: `Route` its summary and the rest of its operation, the class it answers with
 * (`response`), the errors it answers with by status (`errors`, the app's error body) and any other answer
 * (`responses`); `Exclude` leaves a route, or every route of a controller, out of the docs.
 *
 * @example
 *
 * ```ts
 * @Docs.Route({
 *   errors: { 404: 'No API key has this id' },
 *   response: ApiKeyDto,
 *   summary: 'Revokes a key',
 * })
 * @Delete(':id')
 * revoke (…): Promise<ApiKeyDto> { … }
 * ```
 */
export interface Docs {
  Exclude: () => CustomDecorator
  Route: (options: DocsRouteOptions) => CustomDecorator
}

export const Docs: Readonly<Docs> = Object.freeze({
  Exclude,
  Route,
})
