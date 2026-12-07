import { AuthCallerKind, AuthRole } from '@packages/auth'
import { Field } from '@ts-foundation/schema'

export class AuthMeResponseDto {

  @Field.Uuid({ description: 'The id of the user, for a session, or of the key' })
  id: string

  @Field.Enum({
    description: 'How the caller proved who it is',
    of: AuthCallerKind,
  })
  kind: AuthCallerKind

  @Field.String({ description: 'The name of the user or of the key' })
  name: string

  @Field.Enum({
    description: 'What the caller may do',
    of: AuthRole,
  })
  role: AuthRole

}
