import { Logger } from '@nestjs/common'
import type { DebugMsg } from '@packages/debug'
import { isFailure, isIssue, IssueCode } from '@ts-foundation/core/exceptions'

const logger = new Logger('Project.cli')

type CliFailureArgs = {
  command?: string
  error: unknown
}

/**
 * @description Sets the exit code to 1 and reports a failed command at `error`, in the shape of `ExceptionsFilter`'s
 * entries, unless a `TryCatch` reported it already; never the `cause`, so a wrapped error stays out of the log.
 */
export const reportCliFailure = ({ command, error }: CliFailureArgs): void => {
  process.exitCode = 1

  if (isIssue(error) && error.reported) return

  const failure = isFailure(error) ? error : undefined

  logger.error({
    sender: failure?.sender,
    method: failure?.method,
    code: isIssue(error) ? error.code : IssueCode.Runtime,
    message: error instanceof Error ? error.message : String(error),
    args: {
      command,
      failure_args: failure?.args,
    },
    stack: error instanceof Error ? error.stack : undefined,
  } satisfies DebugMsg)
}
