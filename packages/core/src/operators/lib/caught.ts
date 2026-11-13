import {
  isIssue,
  IssueCode,
  OperationCanceledIssue,
} from '../../exceptions'

export const messageOf = (caught: unknown): string => {
  if (caught instanceof Error) return caught.message

  if (typeof caught === 'object' && caught !== null && 'message' in caught && typeof caught.message === 'string') {
    return caught.message
  }

  return String(caught)
}

export const isCanceled = (caught: unknown): boolean => {
  if (caught instanceof OperationCanceledIssue) return true

  return isIssue(caught) && caught.code === IssueCode.OperationCanceled
}
