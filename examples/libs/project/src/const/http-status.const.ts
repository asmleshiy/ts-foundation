import {
  ConnectionFailure,
  DatabaseUniqueFailure,
  ExistsFailure,
  HttpStatus,
  NotFoundFailure,
  ValidationFailure,
} from '@ts-foundation/core/exceptions'

import type { HttpStatusRule } from '../types/http-status.types'

/**
 * @description The statuses of the generic failures, as `ExceptionsFilter` answers them: an invalid input, a missing
 * record, a record that already exists, and a service the app depends on being unreachable (503). The failure itself
 * is answered as is, its own `code` included; every other issue keeps its own status, a generic failure's being 500.
 */
export const HTTP_STATUS_RULES: readonly HttpStatusRule[] = Object.freeze([
  {
    from: ValidationFailure,
    http_status: HttpStatus.BadRequest,
  },
  {
    from: NotFoundFailure,
    http_status: HttpStatus.NotFound,
  },
  {
    from: DatabaseUniqueFailure,
    http_status: HttpStatus.Conflict,
  },
  {
    from: ExistsFailure,
    http_status: HttpStatus.Conflict,
  },
  {
    from: ConnectionFailure,
    http_status: HttpStatus.ServiceUnavailable,
  },
])
