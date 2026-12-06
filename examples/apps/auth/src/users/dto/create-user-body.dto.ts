import { Schema } from '@ts-foundation/schema'

import { UserFieldsDto } from './user-fields.dto'

export class CreateUserBodyDto extends Schema.Pick({
  keys: ['email', 'name', 'password', 'role'],
  of: UserFieldsDto,
}) {}
