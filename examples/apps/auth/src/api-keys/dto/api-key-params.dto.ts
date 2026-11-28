import { Field } from '@ts-foundation/schema'

export class ApiKeyParamsDto {

  @Field.Uuid({ description: 'The key\'s id' })
  id: string

}
