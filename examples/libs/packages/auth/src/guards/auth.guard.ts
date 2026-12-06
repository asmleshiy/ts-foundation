import type { CanActivate, ExecutionContext } from '@nestjs/common'
import { Inject, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { UnauthorizedFailure } from '@ts-foundation/core/exceptions'

import { AUTH_ROLE_METADATA, AUTH_STRATEGIES } from '../const/auth.const'
import type { AuthRole } from '../enums/auth-role.enum'
import { PermissionFailure } from '../failures/auth.failures'
import type { AuthStrategy } from '../interfaces/auth.interfaces'
import type { AuthCaller, AuthRequest } from '../types/auth.types'
import { isRoleAtLeast } from '../utils/auth-role'

/**
 * @description Lets a route without `Auth.Role` through; on one with it, asks the first strategy matching the request
 * for the caller (`UnauthorizedFailure` when none matches), rejects a lower role with `PermissionFailure` and puts the
 * caller on the request.
 */
@Injectable()
export class AuthGuard implements CanActivate {

  constructor (
    @Inject(AUTH_STRATEGIES)
    private readonly strategies: AuthStrategy[],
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
    const caller = await this.authenticate(request)

    if (!isRoleAtLeast(caller.role, role)) {
      throw new PermissionFailure({ message: `The route needs the role ${ role } or above` })
    }

    request.auth_caller = caller

    return true
  }

  private async authenticate (request: AuthRequest): Promise<AuthCaller | never> {
    const strategy = this.strategies.find(each => each.matches(request))

    if (!strategy) throw new UnauthorizedFailure({ message: 'The request carries no credential' })

    return strategy.authenticate(request)
  }

}
