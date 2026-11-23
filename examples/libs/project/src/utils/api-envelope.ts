import type { OpenApiEnvelopeArgs } from '@ts-foundation/openapi'
import type { JsonSchema } from '@ts-foundation/schema'

/**
 * @description `ApiResponse` around a response's schema, as `ResponseInterceptor` and `ExceptionsFilter` send it: an
 * error status's schema as `error`, any other's as `data`.
 */
export const apiEnvelopeOf = ({ schema, status }: OpenApiEnvelopeArgs): JsonSchema => {
  const key = status === 'default' || status >= 400 ? 'error' : 'data'

  return {
    properties: {
      [key]: schema,
      request_id: { type: 'string' },
      timestamp: {
        description: 'Milliseconds since the epoch',
        type: 'integer',
      },
    },
    required: key === 'error' ? ['error', 'request_id', 'timestamp'] : ['request_id', 'timestamp'],
    type: 'object',
  }
}
