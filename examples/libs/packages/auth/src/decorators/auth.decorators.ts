import type { CustomDecorator, ExecutionContext } from '@nestjs/common'
import { createParamDecorator, SetMetadata } from '@nestjs/common'
import { TypeFailure } from '@ts-foundation/core/exceptions'

import { AUTH_ROLE_METADATA } from '../const/auth.const'
import type { AuthRole } from '../enums/auth-role.enum'
import type { AuthCaller, AuthRequest } from '../types/auth.types'

const Role = (role: AuthRole): CustomDecorator => SetMetadata(AUTH_ROLE_METADATA, role)

const Caller = createParamDecorator((_data: unknown, context: ExecutionContext): AuthCaller | never => {
  const { auth_caller } = context
    .switchToHttp()
    .getRequest<AuthRequest>()

  if (!auth_caller) throw new TypeFailure({ message: 'Auth.Caller() needs Auth.Role on its route or controller' })

  return auth_caller
})

/**
 * @description `Role` makes a route, or every route of a controller, need a caller of `role` or above: the global
 * guard answers 401 without a proven caller and 403 for a lower role; a route without it is open. `Caller` is the
 * route parameter holding the caller; on a route without a role it throws `TypeFailure`, a mistake of the route.
 */
export interface Auth {
  Caller: () => ParameterDecorator
  Role: (role: AuthRole) => CustomDecorator
}

export const Auth: Readonly<Auth> = Object.freeze({
  Caller,
  Role,
})
