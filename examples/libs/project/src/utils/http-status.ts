import type { Issue } from '@ts-foundation/core/exceptions'
import { HttpStatus, isIssue } from '@ts-foundation/core/exceptions'

import { HTTP_STATUS_RULES } from '../const/http-status.const'

/**
 * @description The status `ExceptionsFilter` answers an issue with: the first `HTTP_STATUS_RULES` match, else the
 * issue's own `http_status`, 500 when it has none or it is not an error status.
 */
export const httpStatusOf = (issue: Issue): number => {
  const status = HTTP_STATUS_RULES
    .find(({ from }) => issue instanceof from)
    ?.http_status ?? issue.http_status

  if (status === undefined || status < 400 || status > 599) return HttpStatus.InternalServerError

  return status
}

/**
 * @description `e` is an issue answered with a server error, 500 or above.
 */
export const isServerIssue = (e: unknown): boolean => isIssue(e) && httpStatusOf(e) >= HttpStatus.InternalServerError
