import { Schema } from '@ts-foundation/schema'

import { UserFieldsDto } from './user-fields.dto'

export class UserParamsDto extends Schema.Pick({
  keys: ['id'],
  of: UserFieldsDto,
}) {}
