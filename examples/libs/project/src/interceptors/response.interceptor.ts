import type { ApiResponse } from '@examples/core'
import { isSchemaClass } from '@examples/core'
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common'
import { Injectable, StreamableFile } from '@nestjs/common'
import { Schema } from '@ts-foundation/schema'
import type { FastifyRequest } from 'fastify'
import type { Observable } from 'rxjs'
import { map } from 'rxjs'

type Response<T> = ApiResponse<T | unknown> | StreamableFile

const encodedOf = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(encodedOf)
  if (typeof value !== 'object' || value === null || !isSchemaClass(value.constructor)) return value

  return Schema.encode({
    mask_secrets: true,
    omit_hidden: true,
    value,
  })
}

/**
 * @description Wraps every route's result into `ApiResponse` as `data`; a `StreamableFile` is sent as is. An instance
 * of a `Field` class, alone or in an array, is sent as `Schema.encode` writes it: each field under its `alias`, so one
 * class reads a request and writes a response; a `secret` field as `********`, a `hidden` field left out, at any
 * depth.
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
          data: encodedOf(data),
          request_id: id,
          timestamp: Date.now(),
        }
      }))
  }

}
