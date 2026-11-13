export type SimpleResponse<T = unknown> = {
  data: T
  status: number
}

export type HttpError = {
  message: string
  name: string
  response: SimpleResponse<any>
}
