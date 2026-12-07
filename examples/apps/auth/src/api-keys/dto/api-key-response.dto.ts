import { Field, Schema } from '@ts-foundation/schema'

import { ApiKeyFieldsDto } from './api-key-fields.dto'

export class ApiKeyResponseDto extends Schema.Pick({
  keys: ['id', 'name', 'role'],
  of: ApiKeyFieldsDto,
}) {

  @Field.Date({ description: 'When the key was created' })
  created_at: Date

  @Field.String({ description: 'The first characters of the secret, to tell keys apart' })
  key_prefix: string

  @Field.Date({
    description: 'When the key was last used, written in batches, so a few seconds late',
    optional: true,
  })
  last_used_at?: Date

  @Field.Date({
    description: 'When the key was revoked; a revoked key is refused',
    optional: true,
  })
  revoked_at?: Date

  @Field.Uuid({ description: 'The user owning the key: the one who created it, or the owner key:create named' })
  user_id: string

}
