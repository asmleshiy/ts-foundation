import type { CustomDecorator } from '@nestjs/common'
import { SetMetadata } from '@nestjs/common'

import {
  DOCS_EXCLUDE_METADATA,
  DOCS_OPERATION_METADATA,
  DOCS_RESPONSES_METADATA,
} from '../const/docs.const'
import type { DocsOperationOptions, DocsResponseOptions } from '../types/docs.types'

const Exclude = (): CustomDecorator => SetMetadata(DOCS_EXCLUDE_METADATA, true)

const Operation = (options: DocsOperationOptions): MethodDecorator => SetMetadata(DOCS_OPERATION_METADATA, options)

const Response = (options: DocsResponseOptions): MethodDecorator => (_target, _key, descriptor) => {
  const handler = descriptor.value as object
  const responses = (Reflect.getOwnMetadata(DOCS_RESPONSES_METADATA, handler) ?? []) as DocsResponseOptions[]

  Reflect.defineMetadata(DOCS_RESPONSES_METADATA, [options, ...responses], handler)
}

/**
 * @description Documents a route: `Operation` its summary, description, tags, id and the media type of its body,
 * `Response` one of its responses, repeatable, a class as `of` (`[Class]` for an array of it) or a JSON Schema as
 * `schema`, its `media_type` (`application/json` when left out, the envelope wrapping JSON only) and `headers`;
 * `Exclude` leaves a route, or every route of a controller, out of the docs.
 */
export interface Docs {
  Exclude: () => CustomDecorator
  Operation: (options: DocsOperationOptions) => MethodDecorator
  Response: (options: DocsResponseOptions) => MethodDecorator
}

export const Docs: Readonly<Docs> = Object.freeze({
  Exclude,
  Operation,
  Response,
})
