
import {
  FailureInstance,
  Http400BadRequestFailure,
  Http401UnauthorizedFailure,
  Http403ForbiddenFailure,
  Http404NotFoundFailure,
  Http408RequestTimeoutFailure,
  Http500InternalServerErrorFailure,
  HTTP_STATUS,
  HttpFailure,
  NilResultFailure,
} from '../../exceptions'
import { inRange, isNil } from '../../utils'

import {
  HttpError,
  SimpleResponse,
} from './http.types'

export abstract class Http {

  static isSuccess<T> ({ status }: SimpleResponse<T>): boolean {
    return inRange(status, 200, 300)
  }

  static responseData<T> ({ data }: SimpleResponse<T>): T {
    return data
  }

  static responseDataOrThrowNilResult<T> ({ data }: SimpleResponse<T>): T | never {
    if (isNil(data)) {
      throw new NilResultFailure()
    }

    return data
  }

  static fromError = (e: HttpError | FailureInstance): FailureInstance => {

    if (e instanceof FailureInstance) return e

    const { status, data: args } = e.response ?? {}

    switch (true) {
      case status === HTTP_STATUS.BadRequest:
        return new Http400BadRequestFailure({ args })
      case status === HTTP_STATUS.Unauthorized:
        return new Http401UnauthorizedFailure({ args })
      case status === HTTP_STATUS.Forbidden:
        return new Http403ForbiddenFailure({ args })
      case status === HTTP_STATUS.NotFound:
        return new Http404NotFoundFailure({ args })
      case status === HTTP_STATUS.RequestTimeout:
        return new Http408RequestTimeoutFailure({ args })
      case status === HTTP_STATUS.InternalServerError:
        return new Http500InternalServerErrorFailure({ args })
      default:
        return new HttpFailure({
          http_status: status,
          args: {
            status,
            message: typeof e === 'object' ? e.message : e,
          },
        })
    }
  }

  static throwFailure = (e: HttpError | FailureInstance): never => {
    throw Http.fromError(e)
  }

}
