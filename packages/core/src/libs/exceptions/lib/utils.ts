import { IssueReasonDecode } from './types'

export const issueReasonDecode = (value: string): IssueReasonDecode => {

  return value
    .split('.')
    .map(part => Number.parseInt(part, 10)) as IssueReasonDecode
}
