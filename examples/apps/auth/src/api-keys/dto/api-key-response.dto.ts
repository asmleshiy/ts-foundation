import { AuthRole } from '@packages/auth'
import { Field } from '@ts-foundation/schema'

export class ApiKeyResponseDto {

  @Field.Date({ description: 'When the key was created' })
  created_at: Date

  @Field.Uuid({
    description: 'The key that created it; none for a key from the key:create script',
    optional: true,
  })
  created_by?: string

  @Field.Uuid({ description: 'The key\'s id' })
  id: string

  @Field.String({ description: 'The first characters of the secret, to tell keys apart' })
  key_prefix: string

  @Field.Date({
    description: 'When the key was last used, written in batches, so a few seconds late',
    optional: true,
  })
  last_used_at?: Date

  @Field.String({ description: 'What the key is for' })
  name: string

  @Field.Date({
    description: 'When the key was revoked; a revoked key is refused',
    optional: true,
  })
  revoked_at?: Date

  @Field.Enum({
    description: 'What the key may do',
    of: AuthRole,
  })
  role: AuthRole

}
