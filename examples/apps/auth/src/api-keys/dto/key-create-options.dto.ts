import { Field, Schema } from '@ts-foundation/schema'

import { USER_EMAIL_RULE } from '../../users/const/users.const'

import { ApiKeyFieldsDto } from './api-key-fields.dto'

/**
 * @description The options of `key:create`, as nest-commander passes them: a key's fields, and its owner's email,
 * kept as a user's email is.
 */
export class KeyCreateOptionsDto extends Schema.Pick({
  keys: ['name', 'role'],
  of: ApiKeyFieldsDto,
}) {

  @Field.Email({
    ...USER_EMAIL_RULE,
    description: 'The email of the user owning the key',
  })
  owner: string

}
