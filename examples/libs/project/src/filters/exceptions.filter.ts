import type { ApiError, ApiResponse } from '@examples/core'
import { AppEnv } from '@examples/core'
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import { Catch, HttpException, Inject } from '@nestjs/common'
import type { ConfService } from '@packages/conf'
import { CONF_SERVICE } from '@packages/conf'
import type { DebugService } from '@packages/debug'
import { DEBUG_SERVICE } from '@packages/debug'
import type { ValidationIssue } from '@ts-foundation/core/exceptions'
import {
  HttpStatus,
  isFailure,
  isIssue,
  IssueCode,
  ValidationFailure,
} from '@ts-foundation/core/exceptions'
import type { Combine } from '@ts-foundation/core/types'
import type { FastifyReply, FastifyRequest } from 'fastify'

import { PROJECT_CONFIG } from '../const/project.const'
import type { ProjectConfig } from '../types/project.types'
import { httpStatusOf } from '../utils/http-status'

type ExceptionReport = {
  error: ApiError
  http_status: number
}

type ExceptionLogArgs = Combine<
  & ExceptionReport
  & {
    exception: unknown
    request: FastifyRequest
  }
>

type HttpReportArgs = {
  http_status: number
  message: string
}

const INTERNAL_MESSAGE = 'Internal server error'

/**
 * @description The library's code for the statuses Nest's `HttpException`s answer with that have a class of their own;
 * any other client error is `Validation`, anything else `Runtime`.
 */
const CODE_BY_STATUS: ReadonlyMap<number, IssueCode> = new Map<number, IssueCode>([
  [HttpStatus.BadRequest, IssueCode.Validation],
  [HttpStatus.Unauthorized, IssueCode.Unauthorized],
  [HttpStatus.Forbidden, IssueCode.Forbidden],
  [HttpStatus.NotFound, IssueCode.NotFound],
  [HttpStatus.Conflict, IssueCode.Conflict],
  [HttpStatus.TooManyRequests, IssueCode.OperationThrottled],
])

const issuesOf = (exception: unknown): ValidationIssue[] | undefined => {
  if (exception instanceof ValidationFailure) return exception.issues

  return undefined
}

const codeOf = (http_status: number): IssueCode => {
  const code = CODE_BY_STATUS.get(http_status)

  if (code) return code

  return http_status < HttpStatus.InternalServerError ? IssueCode.Validation : IssueCode.Runtime
}

const httpReportOf = ({ http_status, message }: HttpReportArgs): ExceptionReport => ({
  error: {
    code: codeOf(http_status),
    message,
  },
  http_status,
})

const reportOf = (exception: unknown): ExceptionReport => {
  if (isIssue(exception)) {
    const { code, message } = exception

    return {
      error: {
        code,
        issues: issuesOf(exception),
        message,
      },
      http_status: httpStatusOf(exception),
    }
  }

  if (exception instanceof HttpException) {
    return httpReportOf({
      http_status: exception.getStatus(),
      message: exception.message,
    })
  }

  return {
    error: {
      code: IssueCode.Runtime,
      message: exception instanceof Error ? exception.message : INTERNAL_MESSAGE,
    },
    http_status: HttpStatus.InternalServerError,
  }
}

/**
 * @description What production answers: no `issues`, and a generic message for a server error.
 */
const publicErrorOf = ({ error, http_status }: ExceptionReport): ApiError => {
  const { code, message } = error

  return {
    code,
    message: http_status >= HttpStatus.InternalServerError ? INTERNAL_MESSAGE : message,
  }
}

/**
 * @description Answers every error in `ApiResponse` as `error`: the library's issues with their `code` and
 * `http_status` (500 when they carry none); Nest's `HttpException`s, Fastify's body errors among them (a bad body, an
 * unsupported content type), with their status and the library's code for it (`Validation` for a client error without
 * one); anything else as 500 with the `Runtime` code. A server error is logged with its stack, a client error at
 * `debug` without it, and an issue a `Method.TryCatch` already reported (`issue.reported`) is not logged again. Outside
 * production the answer carries the error as is; in production it leaves out `issues` and gives a server error a
 * generic message.
 */
@Catch()
export class ExceptionsFilter implements ExceptionFilter {

  constructor (
    @Inject(CONF_SERVICE)
    private readonly confService: ConfService,
    @Inject(DEBUG_SERVICE)
    private readonly debugService: DebugService,
  ) {}

  private get config (): ProjectConfig {
    return this.confService.get<ProjectConfig>(PROJECT_CONFIG)
  }

  catch (exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp()
    const request = http.getRequest<FastifyRequest>()
    const { error, http_status } = reportOf(exception)
    const { env } = this.config

    this.log({
      error,
      exception,
      http_status,
      request,
    })

    http
      .getResponse<FastifyReply>()
      .status(http_status)
      .send({
        error: env === AppEnv.Prod ? publicErrorOf({ error, http_status }) : error,
        request_id: request.id,
        timestamp: Date.now(),
      } satisfies ApiResponse)
  }

  private log ({ error, exception, http_status, request }: ExceptionLogArgs): void {
    if (isIssue(exception) && exception.reported) return

    const { code, message } = error
    const failure = isFailure(exception) ? exception : undefined
    const entry = {
      args: {
        failure_args: failure?.args,
        http_status,
        request_id: request.id,
        url: `${ request.method } ${ request.url }`,
      },
      code,
      message,
      method: failure?.method,
      sender: failure?.sender ?? ExceptionsFilter.name,
      stack: http_status >= HttpStatus.InternalServerError && exception instanceof Error ? exception.stack : undefined,
    }

    if (http_status >= HttpStatus.InternalServerError) {
      this.debugService.error(entry)

      return
    }

    this.debugService.debug(entry)
  }

}
