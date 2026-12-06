import type { DynamicModule, Type } from '@nestjs/common'
import type { Combine } from '@ts-foundation/core/types'
import type { FastifyRequest } from 'fastify'

import type { AuthCallerKind } from '../enums/auth-caller-kind.enum'
import type { AuthRole } from '../enums/auth-role.enum'
import type { AuthStrategy } from '../interfaces/auth.interfaces'

/**
 * @description Who a credential belongs to, as a verify service finds it: the key, or the user of a session, with its
 * role.
 */
export type AuthPrincipal = {
  id: string
  name: string
  role: AuthRole
}

/**
 * @description Who calls: the principal a strategy proved, and how it proved it.
 */
export type AuthCaller = Combine<
  & AuthPrincipal
  & { kind: AuthCallerKind }
>

/**
 * @description `strategies` prove who calls, the first one matching a request asked; `imports` are the modules their
 * dependencies come from.
 */
export type AuthForRootArgs = {
  imports?: (DynamicModule | Type)[]
  strategies: Type<AuthStrategy>[]
}

/**
 * @description A request the guard let through, holding its caller on a route that names a role.
 */
export type AuthRequest = FastifyRequest & {
  auth_caller?: AuthCaller
}
