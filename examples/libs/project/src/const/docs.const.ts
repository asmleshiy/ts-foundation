import type { OpenApiResponses } from '@ts-foundation/openapi'
import type { JsonSchema } from '@ts-foundation/schema'

const ISSUE: JsonSchema = {
  properties: {
    code: { type: 'string' },
    message: { type: 'string' },
    path: { type: 'string' },
  },
  required: ['code', 'message', 'path'],
  type: 'object',
}

/**
 * @description The `error` of `ApiResponse`, as `ExceptionsFilter` writes it: the body of every error answer.
 */
export const API_ERROR: JsonSchema = {
  properties: {
    code: {
      description: 'The issue code: `3.<status>` for an HTTP error',
      type: 'string',
    },
    issues: {
      description: 'Every problem with the input, outside production only',
      items: ISSUE,
      type: 'array',
    },
    message: { type: 'string' },
  },
  required: ['code', 'message'],
  type: 'object',
}

/**
 * @description The responses every route can give, as `ExceptionsFilter` writes them: a bad request and a failure.
 */
export const API_ERROR_RESPONSES = Object.freeze({
  400: {
    description: 'The request is invalid',
    schema: API_ERROR,
  },
  500: {
    description: 'The server failed',
    schema: API_ERROR,
  },
} satisfies OpenApiResponses)
