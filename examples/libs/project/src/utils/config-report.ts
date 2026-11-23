import { ValidationIssue } from '@ts-foundation/core/exceptions'

type ConfigReportArgs = {
  issues: ValidationIssue[]
}

/**
 * @description One line per invalid variable, the messages aligned, for a process that stops before its logger exists.
 */
export const configReportOf = ({ issues }: ConfigReportArgs): string => {
  const width = Math.max(...issues.map(({ path }) => path.length))
  const lines = issues.map(({ message, path }) => `  ${ path.padEnd(width) }  ${ message }`)

  return ['Invalid configuration:', ...lines].join('\n')
}
