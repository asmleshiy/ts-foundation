import type { FastifyRequest } from 'fastify'

import type { AuthCaller } from '../types/auth.types'

/**
 * @description One way of proving who calls: `matches` tells whether a request carries its credential, and
 * `authenticate` returns the caller of a request it matches, or rejects with a 401 failure.
 */
export interface AuthStrategy {
  authenticate (request: FastifyRequest): Promise<AuthCaller>
  matches (request: FastifyRequest): boolean
}
