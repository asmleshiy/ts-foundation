import type { ApiResponse } from '@examples/core'
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common'
import { Injectable, StreamableFile } from '@nestjs/common'
import type { FastifyRequest } from 'fastify'
import type { Observable } from 'rxjs'
import { map } from 'rxjs'

type Response<T> = ApiResponse<T> | StreamableFile

/**
 * @description Wraps every route's result into `ApiResponse` as `data`; a `StreamableFile` is sent as is.
 */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, Response<T>> {

  intercept (context: ExecutionContext, next: CallHandler<T>): Observable<Response<T>> {
    const { id } = context
      .switchToHttp()
      .getRequest<FastifyRequest>()

    return next
      .handle()
      .pipe(map(data => {
        if (data instanceof StreamableFile) return data

        return {
          data,
          request_id: id,
          timestamp: Date.now(),
        }
      }))
  }

}
