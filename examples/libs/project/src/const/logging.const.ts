import type { TryCatchLogging } from '@ts-foundation/core/decorators'

import { isServerIssue } from '../utils/http-status'

/**
 * @description The `Method.TryCatch` logging of a method on the request path, spread beside the method's own `args`:
 * a server error is reported at `error`; a client error passes to `ExceptionsFilter` unreported, logged there at
 * `debug`.
 */
export const SERVER_ISSUES_LOGGING: TryCatchLogging = Object.freeze({
  error: { if: isServerIssue },
} as const satisfies TryCatchLogging)
