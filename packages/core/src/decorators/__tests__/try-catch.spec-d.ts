import { describe, expectTypeOf, it } from 'vitest'

import { Method } from '..'
import { Issue } from '../../exceptions'
import { Resolve } from '../../operators'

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

  it('should accept an entry taking the arguments of the method, or fewer', () => {
    class Target {

      @Method.TryCatch({ entry: (id: string, page: number) => ({ id, page }) })
      async fetch (id: string, page: number): Promise<string> {
        return `${ id }${ page }`
      }

      @Method.TryCatch({ entry: () => ({ scope: 'all' }) })
      async list (id: string): Promise<string> {
        return id
      }

    }

    expectTypeOf(Target).toBeConstructibleWith()
  })

  it('should reject an entry not taking the arguments of the method', () => {
    class Target {

      // @ts-expect-error entry takes a number, the method a string
      @Method.TryCatch({ entry: (page: number) => ({ page }) })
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

      @Method.TryCatch({ resolve: Resolve.throwError })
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
    // @ts-expect-error logging takes true only
    Method.TryCatch({ logging: false })

    expectTypeOf(Method.TryCatch).toBeCallableWith()
  })

})
