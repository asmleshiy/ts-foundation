import { IssueReasonDecode } from './types'

export const issueReasonDecode = (value: string): IssueReasonDecode => {

  return value
    .split('.')
    .map(Number.parseInt) as [number, number, number]
}
