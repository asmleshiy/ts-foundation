/**
 * @description The part of an HTTP response the `Http` operators read.
 */
export type SimpleResponse<T = unknown> = {
  data: T
  status: number
}

/**
 * @description The shape of an HTTP client error, such as an axios error; `response` is missing when the request
 * never got one.
 */
export type HttpError = {
  message: string
  name: string
  response?: SimpleResponse | undefined
}
