/**
 * @description The part of an HTTP response the `Http` operators read.
 */
export type SimpleResponse<T = unknown> = {
  data: T
  status: number
}
