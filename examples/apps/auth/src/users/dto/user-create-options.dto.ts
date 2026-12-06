import { Field, FieldAlias, Schema } from '@ts-foundation/schema'

import { UserFieldsDto } from './user-fields.dto'

/**
 * A `Pick` inside `Merge`'s list infers every key of its class, so each one is declared first.
 */
const UserCreateRequiredFields = Schema.Pick({
  keys: ['email', 'name', 'role'],
  of: UserFieldsDto,
})

const UserCreatePasswordField = Schema.Pick({
  keys: ['password'],
  of: UserFieldsDto,
})

/**
 * @description The options of `user:create`, as nest-commander passes them: camelCased flag names, so a field of two
 * words reads its camelCase alias. The password is optional here, `--password-stdin` reading it instead.
 */
export class UserCreateOptionsDto extends Schema.Merge({
  of: [
    UserCreateRequiredFields,
    Schema.Partial({ of: UserCreatePasswordField }),
  ],
}) {

  @Field.Boolean({
    alias: FieldAlias.CamelCase,
    description: 'Reads the password from the first line of the standard input',
    optional: true,
  })
  password_stdin?: boolean

}
