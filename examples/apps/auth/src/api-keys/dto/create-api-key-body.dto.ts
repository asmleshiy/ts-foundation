import { AuthRole } from '@packages/auth'
import { Field } from '@ts-foundation/schema'

export class CreateApiKeyBodyDto {

  @Field.String({
    description: 'What the key is for',
    max: 100,
    min: 1,
    trim: true,
  })
  name: string

  @Field.Enum({
    description: 'What the key may do: a role below the caller\'s, any role for an owner',
    of: AuthRole,
  })
  role: AuthRole

}
