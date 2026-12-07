import { Field, Schema } from '@ts-foundation/schema'

import { UserFieldsDto } from './user-fields.dto'

export class UserResponseDto extends Schema.Pick({
  keys: ['email', 'id', 'name', 'role'],
  of: UserFieldsDto,
}) {

  @Field.Date({ description: 'When the user was created' })
  created_at: Date

  @Field.Uuid({
    description: 'The user who created it; none for a user from the user:create script',
    optional: true,
  })
  created_by?: string

  @Field.Date({
    description: 'When the user was disabled; a disabled user can log in no more, and their keys are revoked',
    optional: true,
  })
  disabled_at?: Date

}
