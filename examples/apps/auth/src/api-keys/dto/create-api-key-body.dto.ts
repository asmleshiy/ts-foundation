import { Schema } from '@ts-foundation/schema'

import { ApiKeyFieldsDto } from './api-key-fields.dto'

export class CreateApiKeyBodyDto extends Schema.Pick({
  keys: ['name', 'role'],
  of: ApiKeyFieldsDto,
}) {}
