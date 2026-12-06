import { Schema } from '@ts-foundation/schema'

import { ApiKeyFieldsDto } from './api-key-fields.dto'

export class ApiKeyParamsDto extends Schema.Pick({
  keys: ['id'],
  of: ApiKeyFieldsDto,
}) {}
