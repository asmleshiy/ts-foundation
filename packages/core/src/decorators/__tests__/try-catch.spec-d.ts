import { describe, expectTypeOf, it } from 'vitest'

import { Method } from '..'
import {
  ConflictFailure,
  ConnectionFailure,
  isFailure,
  Issue,
  NotFoundFailure,
} from '../../exceptions'
import { Http } from '../../operators'

describe('Method.TryCatch', () => {

  it('should accept any method without args', () => {
    class Target {

      @Method.TryCatch()
      read (): number {
        return 1
      }

      @Method.TryCatch({ logging: true })
      async fetch (): Promise<string> {
        return ''
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should accept logging.args taking the arguments of the method, or fewer', () => {
    class Target {

      @Method.TryCatch({
        logging: {
          args: (id: string, page: number) => ({ id, page }),
        },
      })
      async fetch (id: string, page: number): Promise<string> {
        return `${ id }${ page }`
      }

      @Method.TryCatch({
        logging: {
          args: () => ({ scope: 'all' }),
        },
      })
      async list (id: string): Promise<string> {
        return id
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should reject logging.args not taking the arguments of the method', () => {
    class Target {

      // @ts-expect-error args takes a number, the method a string
      @Method.TryCatch({
        logging: {
          args: (page: number) => ({ page }),
        },
      })
      async fetch (id: string): Promise<string> {
        return id
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should accept a resolve returning the result type of the method', () => {
    class Target {

      @Method.TryCatch({ resolve: () => undefined })
      async fetch (): Promise<string | undefined> {
        return ''
      }

      @Method.TryCatch({ resolve: async () => '' })
      async load (): Promise<string> {
        return ''
      }

      @Method.TryCatch({ resolve: () => 0 })
      read (): number {
        return 1
      }

      @Method.TryCatch({
        resolve: (e): never => {
          throw new ConflictFailure({ cause: e })
        },
      })
      async strict (): Promise<string> {
        return ''
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should reject a resolve returning another type', () => {
    class Target {

      // @ts-expect-error resolve returns undefined, the method a string
      @Method.TryCatch({ resolve: () => undefined })
      async fetch (): Promise<string> {
        return ''
      }

      // @ts-expect-error resolve returns a promise, the method is sync
      @Method.TryCatch({ resolve: async () => 1 })
      read (): number {
        return 1
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should hand resolve the issue', () => {
    Method.TryCatch({
      resolve: e => {
        expectTypeOf(e).toEqualTypeOf<Issue>()
      },
    })
  })

  it('should reject logging other than true', () => {
    // @ts-expect-error logging takes true or an object
    Method.TryCatch({ logging: false })

    expectTypeOf(Method.TryCatch).toBeCallableWith()
  })

  it('should accept levels taking true or one filter, beside args', () => {
    class Target {

      @Method.TryCatch({
        logging: {
          args: (id: string) => ({ id }),
          debug: true,
          error: { where_not: [NotFoundFailure] },
          info: { if: isFailure },
          warn: { where: [ConnectionFailure] },
        },
      })
      async fetch (id: string): Promise<string> {
        return id
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should reject a level that does not exist', () => {
    Method.TryCatch({
      logging: {
        // @ts-expect-error fatal is not a level
        fatal: true,
      },
    })
  })

  it('should reject a level with two filters', () => {
    Method.TryCatch({
      logging: {
        error: {
          if: isFailure,
          // @ts-expect-error one of where, where_not and if
          where: [ConnectionFailure],
        },
      },
    })
  })

  it('should accept transform as a list of issue transformers', () => {
    Method.TryCatch({ transform: [Http.issueOf] })

    // @ts-expect-error a transformer returns an issue or undefined
    Method.TryCatch({ transform: [(e: unknown) => String(e)] })
  })

})
