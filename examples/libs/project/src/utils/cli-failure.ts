import type { DebugService } from '@packages/debug'
import { isFailure, isIssue, IssueCode } from '@ts-foundation/core/exceptions'

const SENDER = 'Project.cli' as const

type CliFailureArgs = {
  command?: string
  error: unknown
  service: DebugService
}

/**
 * @description Sets the exit code to 1 and reports a failed command at `error`, in the shape of `ExceptionsFilter`'s
 * entries, unless a `TryCatch` reported it already; never the `cause`, so a wrapped error stays out of the log.
 */
export const reportCliFailure = ({ command, error, service }: CliFailureArgs): void => {
  process.exitCode = 1

  if (isIssue(error) && error.reported) return

  const failure = isFailure(error) ? error : undefined

  service.error({
    sender: failure?.sender ?? SENDER,
    method: failure?.method,
    code: isIssue(error) ? error.code : IssueCode.Runtime,
    message: error instanceof Error ? error.message : String(error),
    args: {
      command,
      failure_args: failure?.args,
    },
    stack: error instanceof Error ? error.stack : undefined,
  })
}
