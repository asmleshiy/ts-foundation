import type { DynamicModule, Type } from '@nestjs/common'
import type { FastifyRequest } from 'fastify'

import type { AuthRole } from '../enums/auth-role.enum'
import type { AuthStrategy } from '../interfaces/auth.interfaces'

/**
 * @description Who calls: the key, or any other credential a strategy proves, with its role.
 */
export type AuthCaller = {
  id: string
  name: string
  role: AuthRole
}

/**
 * @description `strategy` proves who calls; `imports` are the modules its dependencies come from.
 */
export type AuthForRootArgs = {
  imports?: (DynamicModule | Type)[]
  strategy: Type<AuthStrategy>
}

/**
 * @description A request the guard let through, holding its caller on a route that names a role.
 */
export type AuthRequest = FastifyRequest & {
  auth_caller?: AuthCaller
}
