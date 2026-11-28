import type { FastifyRequest } from 'fastify'

import type { AuthCaller } from '../types/auth.types'

/**
 * @description One way of proving who calls: the caller of a request, or a rejection with a 401 failure.
 */
export interface AuthStrategy {
  authenticate (request: FastifyRequest): Promise<AuthCaller>
}
