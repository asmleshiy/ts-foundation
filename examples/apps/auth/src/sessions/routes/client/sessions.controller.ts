import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Ip,
  Post,
} from '@nestjs/common'
import type { AuthCaller } from '@packages/auth'
import { Auth, AUTH_ERRORS, AuthRole } from '@packages/auth'
import { SESSION_HEADER, sessionTokenOf } from '@packages/auth/session'
import { Docs } from '@packages/docs'

import { AuthMeResponseDto } from '../../dto/auth-me-response.dto'
import { LoginBodyDto } from '../../dto/login-body.dto'
import { RefreshBodyDto } from '../../dto/refresh-body.dto'
import { SessionTokensResponseDto } from '../../dto/session-tokens-response.dto'
import { SessionsProvider } from '../../providers/sessions.provider'

@Controller('auth')
export class SessionsController {

  constructor (
    private readonly provider: SessionsProvider,
  ) {}

  @Docs.Route({
    errors: {
      401: 'The email or the password is wrong, or the user is disabled',
      429: 'Too many logins for this email; retry in a minute',
    },
    response: SessionTokensResponseDto,
    summary: 'Logs a user in: a new session, its access and refresh tokens shown this once',
  })
  @Post('login')
  login (
    @Body() { email, password }: LoginBodyDto,
    @Ip() ip: string,
  ): Promise<SessionTokensResponseDto> {
    return this.provider.login({ email, ip, password })
  }

  @Docs.Route({
    errors: {
      401: 'The refresh token is unknown, expired or revoked, or was used before, which revokes its session',
      409: 'Another call is rotating the same token; retry',
    },
    response: SessionTokensResponseDto,
    summary: 'Rotates a session\'s tokens: a new pair, the old one refused from then on',
  })
  @Post('refresh')
  refresh (
    @Body() { refresh_token }: RefreshBodyDto,
  ): Promise<SessionTokensResponseDto> {
    return this.provider.refresh(refresh_token)
  }

  @Auth.Role(AuthRole.Viewer)
  @Docs.Route({
    errors: {
      ...AUTH_ERRORS,
      403: 'The caller is an API key, which is revoked instead',
    },
    summary: 'Logs the calling session out',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout')
  logout (
    @Auth.Caller() caller: AuthCaller,
    @Headers(SESSION_HEADER) authorization: string | undefined,
  ): Promise<void> {
    return this.provider.logout({
      caller,
      token: sessionTokenOf(authorization),
    })
  }

  @Auth.Role(AuthRole.Viewer)
  @Docs.Route({
    errors: AUTH_ERRORS,
    response: AuthMeResponseDto,
    summary: 'The caller: a session\'s user, or a key',
  })
  @Get('me')
  me (
    @Auth.Caller() caller: AuthCaller,
  ): AuthMeResponseDto {
    return this.provider.me(caller)
  }

}
