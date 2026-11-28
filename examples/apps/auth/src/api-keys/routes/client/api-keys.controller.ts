import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
} from '@nestjs/common'
import type { AuthCaller } from '@packages/auth'
import { Auth, AuthRole } from '@packages/auth'
import { API_KEY_ERRORS } from '@packages/auth/api-key'
import { Docs } from '@packages/docs'

import { ApiKeyParamsDto } from '../../dto/api-key-params.dto'
import { ApiKeyResponseDto } from '../../dto/api-key-response.dto'
import { CreateApiKeyBodyDto } from '../../dto/create-api-key-body.dto'
import { CreatedApiKeyResponseDto } from '../../dto/created-api-key-response.dto'
import { ApiKeysProvider } from '../../providers/api-keys.provider'

@Auth.Role(AuthRole.Admin)
@Controller('api-keys')
export class ApiKeysController {

  constructor (
    private readonly provider: ApiKeysProvider,
  ) {}

  @Docs.Route({
    errors: {
      ...API_KEY_ERRORS,
      403: 'The caller is no admin, or the role is not below its own',
    },
    response: CreatedApiKeyResponseDto,
    summary: 'Creates a key of a role below the caller\'s, any role for an owner',
  })
  @Post()
  create (
    @Auth.Caller() caller: AuthCaller,
    @Body() body: CreateApiKeyBodyDto,
  ): Promise<CreatedApiKeyResponseDto> {
    return this.provider.create({
      caller,
      name: body.name,
      role: body.role,
    })
  }

  @Docs.Route({
    errors: {
      ...API_KEY_ERRORS,
      403: 'The caller is no admin',
    },
    response: [ApiKeyResponseDto],
    summary: 'Every key, revoked ones included, newest first',
  })
  @Get()
  list (): Promise<ApiKeyResponseDto[]> {
    return this.provider.list()
  }

  @Auth.Role(AuthRole.Viewer)
  @Docs.Route({
    errors: API_KEY_ERRORS,
    response: ApiKeyResponseDto,
    summary: 'The calling key',
  })
  @Get('me')
  me (
    @Auth.Caller() caller: AuthCaller,
  ): Promise<ApiKeyResponseDto> {
    return this.provider.me(caller)
  }

  @Docs.Route({
    errors: {
      ...API_KEY_ERRORS,
      403: 'The caller is no admin, or the key\'s role is not below its own',
      404: 'No API key has this id',
    },
    response: ApiKeyResponseDto,
    summary: 'Revokes a key of a role below the caller\'s, any key for an owner',
  })
  @Delete(':id')
  revoke (
    @Auth.Caller() caller: AuthCaller,
    @Param() params: ApiKeyParamsDto,
  ): Promise<ApiKeyResponseDto> {
    return this.provider.revoke({
      caller,
      id: params.id,
    })
  }

}
