import type { ValidationIssue } from '@ts-foundation/core/exceptions'

export type ApiError = {
  code: string
  issues?: ValidationIssue[]
  message: string
}

export type ApiResponse<TData = unknown, TError = ApiError> = {
  data?: TData
  error?: TError
  request_id: string
  timestamp: number
}
