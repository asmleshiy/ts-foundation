import type { CanActivate, ExecutionContext } from '@nestjs/common'
import { Inject, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { Http403PermissionFailure } from '@ts-foundation/core/exceptions'

import { AUTH_ROLE_METADATA, AUTH_STRATEGY } from '../const/auth.const'
import type { AuthRole } from '../enums/auth-role.enum'
import type { AuthStrategy } from '../interfaces/auth.interfaces'
import type { AuthRequest } from '../types/auth.types'
import { isRoleAtLeast } from '../utils/auth-role'

/**
 * @description Lets a route without `Auth.Role` through; on one with it, asks the strategy for the caller, rejects
 * a lower role with `Http403PermissionFailure` and puts the caller on the request.
 */
@Injectable()
export class AuthGuard implements CanActivate {

  constructor (
    @Inject(AUTH_STRATEGY)
    private readonly strategy: AuthStrategy,
    private readonly reflector: Reflector,
  ) {}

  async canActivate (context: ExecutionContext): Promise<boolean> {
    const role = this.reflector.getAllAndOverride<AuthRole | undefined>(AUTH_ROLE_METADATA, [
      context.getHandler(),
      context.getClass(),
    ])

    if (!role) return true

    const request = context
      .switchToHttp()
      .getRequest<AuthRequest>()
    const caller = await this.strategy.authenticate(request)

    if (!isRoleAtLeast(caller.role, role)) {
      throw new Http403PermissionFailure({ message: `The route needs the role ${ role } or above` })
    }

    request.auth_caller = caller

    return true
  }

}
