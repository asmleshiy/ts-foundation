import { Field } from '@ts-foundation/schema'

import { ApiKeyResponseDto } from './api-key-response.dto'

export class CreatedApiKeyResponseDto extends ApiKeyResponseDto {

  /**
   * Not a `secret` field: this answer is the only one showing it, and a secret field would be masked.
   */
  @Field.String({ description: 'The secret, shown this once; send it in the x-api-key header' })
  key: string

}
