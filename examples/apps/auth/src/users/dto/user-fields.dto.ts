import { AuthRole } from '@packages/auth'
import { Field } from '@ts-foundation/schema'

import { USER_EMAIL_RULE, USER_PASSWORD_RULE } from '../const/users.const'

/**
 * @description Every field of a user, each rule written once: the users' DTOs pick theirs with `Schema.Pick`,
 * `Schema.Partial` and `Schema.Merge`.
 */
export class UserFieldsDto {

  @Field.Email({
    ...USER_EMAIL_RULE,
    description: 'The user\'s email, lowercased: one user per email',
  })
  email: string

  @Field.Uuid({ description: 'The user\'s id' })
  id: string

  @Field.String({
    description: 'The user\'s name',
    max: 100,
    min: 1,
    trim: true,
  })
  name: string

  @Field.String({
    ...USER_PASSWORD_RULE,
    description: 'The password the user logs in with',
    secret: true,
  })
  password: string

  @Field.Enum({
    description: 'What the user may do; a caller manages only users of a role below its own, an owner any',
    of: AuthRole,
  })
  role: AuthRole

}
