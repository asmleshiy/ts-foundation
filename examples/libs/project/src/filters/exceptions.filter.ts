import type { ApiError, ApiResponse } from '@examples/core'
import { AppEnv } from '@examples/core'
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import { Catch, HttpException, Inject } from '@nestjs/common'
import type { ConfService } from '@packages/conf'
import { CONF_SERVICE } from '@packages/conf'
import type { DebugService } from '@packages/debug'
import { DEBUG_SERVICE } from '@packages/debug'
import type {
  Issue,
  ValidationArgs,
  ValidationIssue,
} from '@ts-foundation/core/exceptions'
import {
  Http400ValidationFailure,
  HttpStatus,
  isFailure,
  isIssue,
  IssueCode,
  typeofIssueCode,
  ValidationFailure,
} from '@ts-foundation/core/exceptions'
import type { Combine } from '@ts-foundation/core/types'
import type { FastifyReply, FastifyRequest } from 'fastify'

import { HTTP_STATUS_RULES } from '../const/http-status.const'
import { PROJECT_CONFIG } from '../const/project.const'
import type { ProjectConfig } from '../types/project.types'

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

const statusOf = (status: number | undefined): number => {
  if (status === undefined || status < 400 || status > 599) return HttpStatus.InternalServerError

  return status
}

/**
 * @description The status of the first rule `issue` is an instance of: a generic failure meaning the client's request.
 */
const ruleStatusOf = (issue: Issue): number | undefined => HTTP_STATUS_RULES
  .find(({ from }) => issue instanceof from)
  ?.http_status

const issuesOf = (exception: unknown): ValidationIssue[] | undefined => {
  if (exception instanceof ValidationFailure) return exception.issues
  if (exception instanceof Http400ValidationFailure) return (exception.args as Partial<ValidationArgs> | undefined)?.issues

  return undefined
}

const httpReportOf = ({ http_status, message }: HttpReportArgs): ExceptionReport => {
  const code = `3.${ http_status }`

  return {
    error: {
      code: typeofIssueCode(code) ? code : IssueCode.HttpIssue,
      message,
    },
    http_status,
  }
}

const reportOf = (exception: unknown): ExceptionReport => {
  if (isIssue(exception)) {
    const { code, http_status, message } = exception

    return {
      error: {
        code,
        issues: issuesOf(exception),
        message,
      },
      http_status: statusOf(ruleStatusOf(exception) ?? http_status),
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
      code: IssueCode.Http500InternalServerError,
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
 * `http_status` (500 when they carry none), the generic failures meaning the client's request with the status of
 * `HTTP_STATUS_RULES` instead (a `NotFoundFailure` answers 404, its code `2.4` kept); Nest's `HttpException`s,
 * Fastify's body errors among them (a bad body, an unsupported content type), with the `3.<status>` code of their
 * status; anything else as 500. A server error is logged with its stack, a client error at `debug` without it. Outside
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
