import type { Issue } from '@ts-foundation/core/exceptions'

/**
 * @description An issue of class `from`, or of a subclass, answers with `http_status`.
 */
export type HttpStatusRule = {
  from: abstract new (...args: never[]) => Issue
  http_status: number
}
