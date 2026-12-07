import { Field, Schema } from '@ts-foundation/schema'

import { UserFieldsDto } from '../../users/dto/user-fields.dto'

/**
 * @description The email as a user's; the password only bounded, not held to today's rule, so a password set under an
 * older one still logs in.
 */
export class LoginBodyDto extends Schema.Pick({
  keys: ['email'],
  of: UserFieldsDto,
}) {

  @Field.String({
    description: 'The user\'s password',
    max: 128,
    min: 1,
    secret: true,
  })
  password: string

}
