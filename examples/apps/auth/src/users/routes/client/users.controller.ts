import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common'
import type { AuthCaller } from '@packages/auth'
import { Auth, AUTH_ERRORS, AuthRole } from '@packages/auth'
import { Docs } from '@packages/docs'

import { CreateUserBodyDto } from '../../dto/create-user-body.dto'
import { UserParamsDto } from '../../dto/user-params.dto'
import { UserResponseDto } from '../../dto/user-response.dto'
import { UsersProvider } from '../../providers/users.provider'

@Auth.Role(AuthRole.Admin)
@Controller('users')
export class UsersController {

  constructor (
    private readonly provider: UsersProvider,
  ) {}

  @Docs.Route({
    errors: {
      ...AUTH_ERRORS,
      403: 'The caller is no admin, or the role is not below its own',
      409: 'A user has this email',
    },
    response: UserResponseDto,
    summary: 'Creates a user of a role below the caller\'s, any role for an owner',
  })
  @Post()
  create (
    @Auth.Caller() caller: AuthCaller,
    @Body() { email, name, password, role }: CreateUserBodyDto,
  ): Promise<UserResponseDto> {
    return this.provider.create({ caller, email, name, password, role })
  }

  @Docs.Route({
    errors: {
      ...AUTH_ERRORS,
      403: 'The caller is no admin',
    },
    response: [UserResponseDto],
    summary: 'Every user, disabled ones included, newest first',
  })
  @Get()
  list (): Promise<UserResponseDto[]> {
    return this.provider.list()
  }

  @Docs.Route({
    errors: {
      ...AUTH_ERRORS,
      403: 'The caller is no admin, or the user\'s role is not below its own',
      404: 'No user has this id',
    },
    response: UserResponseDto,
    summary: 'Disables a user of a role below the caller\'s, any user for an owner, and revokes their keys',
  })
  @Patch(':id/disable')
  disable (
    @Auth.Caller() caller: AuthCaller,
    @Param() { id }: UserParamsDto,
  ): Promise<UserResponseDto> {
    return this.provider.disable({ caller, id })
  }

}
