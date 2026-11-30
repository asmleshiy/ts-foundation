import type { Issue } from '@ts-foundation/core/exceptions'
import { HttpStatus, isIssue } from '@ts-foundation/core/exceptions'

/**
 * @description The status `ExceptionsFilter` answers an issue with: its own `http_status`, 500 when it has none or it
 * is not an error status.
 */
export const httpStatusOf = ({ http_status }: Issue): number => {
  if (http_status === undefined || http_status < 400 || http_status > 599) return HttpStatus.InternalServerError

  return http_status
}

/**
 * @description `e` is an issue answered with a server error, 500 or above.
 */
export const isServerIssue = (e: unknown): boolean => isIssue(e) && httpStatusOf(e) >= HttpStatus.InternalServerError
