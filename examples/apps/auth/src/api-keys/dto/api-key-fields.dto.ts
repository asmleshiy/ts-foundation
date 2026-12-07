import { AuthRole } from '@packages/auth'
import { Field } from '@ts-foundation/schema'

/**
 * @description The fields of an API key a caller sets or names, each rule written once: the keys' DTOs pick theirs with
 * `Schema.Pick`.
 */
export class ApiKeyFieldsDto {

  @Field.Uuid({ description: 'The key\'s id' })
  id: string

  @Field.String({
    description: 'What the key is for',
    max: 100,
    min: 1,
    trim: true,
  })
  name: string

  @Field.Enum({
    description: 'What the key may do; a caller manages only keys of a role below its own, an owner any',
    of: AuthRole,
  })
  role: AuthRole

}
