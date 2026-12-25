import { faker } from '@faker-js/faker'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import { Method } from '..'
import {
  Issue,
  IssueCode,
  NotFoundFailure,
  OperationCanceledIssue,
  RejectIssue,
  RuntimeFailure,
  TypeFailure,
} from '../../exceptions'
import { Logger, TsFoundation } from '../../lifecycle'

import { contextOf } from './context'

type Run = (this: object, id: string) => Promise<string>

describe('Method.TryCatch', () => {

  let body: Mock
  let fallback: Mock
  let logger: Logger
  let log: Mock
  let id: string
  let value: string
  let error: Error

  class Target {

    @Method.TryCatch({
      logging: {
        args: (key: string) => ({ id: key }),
      },
    })
    static async lookup (key: string): Promise<string> {
      return body(key)
    }

    @Method.TryCatch({
      logging: {
        args: (key: string) => ({ id: key }),
      },
    })
    async fetch (key: string): Promise<string> {
      return body(key)
    }

    @Method.TryCatch({
      logging: {
        args: (key: string) => ({ id: key }),
      },
    })
    read (key: string): string {
      return body(key)
    }

    @Method.TryCatch()
    async quiet (key: string): Promise<string> {
      return body(key)
    }

    @Method.TryCatch({
      logging: {
        args: () => {
          throw new Error('args')
        },
      },
    })
    async picky (key: string): Promise<string> {
      return body(key)
    }

    @Method.TryCatch({
      logging: true,
      resolve: (e: Issue, key: string): string => fallback(e, key),
    })
    async recover (key: string): Promise<string> {
      return body(key)
    }

    @Method.TryCatch({ resolve: (e: Issue, key: string): string => fallback(e, key) })
    readOrRecover (key: string): string {
      return body(key)
    }

    @Method.TryCatch({ logging: true })
    async plain (key: string): Promise<string> {
      return body(key)
    }

    @Method.TryCatch({ logging: true })
    async outer (key: string): Promise<string> {
      return this.fetch(key)
    }

  }

  const thrown = (e: unknown) => (): never => {
    throw e
  }

  beforeEach(() => {
    body = vi.fn()
    fallback = vi.fn()
    log = vi.fn()
    logger = { log }
    id = faker.string.uuid()
    value = faker.string.alpha(10)
    error = new Error(faker.lorem.sentence())

    TsFoundation.setLogger({ logger })
  })

  afterEach(() => {
    TsFoundation.reset()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when the method succeeds', () => {

      it('should return the result of an async method', async () => {
        // Given:
        body.mockResolvedValue(value)

        // When:
        const sut = await new Target().fetch(id)

        // Then:
        expect(sut).toBe(value)
        expect(body).toHaveBeenCalledExactlyOnceWith(id)
      })

      it('should return the result of a sync method', () => {
        // Given:
        body.mockReturnValue(value)

        // When:
        const sut = new Target().read(id)

        // Then:
        expect(sut).toBe(value)
      })

      it('should NOT report or pick args', async () => {
        // Given:
        const args = vi.fn()

        class Picker {

          @Method.TryCatch({
            logging: { args },
          })
          async run (): Promise<string> {
            return value
          }

        }

        // When:
        await new Picker().run()

        // Then:
        expect(args).not.toHaveBeenCalled()
        expect(log).not.toHaveBeenCalled()
      })

    })

    describe('when an async method rejects with an error from outside the library', () => {

      it('should reject with a RuntimeFailure', async () => {
        // Given:
        body.mockRejectedValue(error)

        // When:
        const sut = new Target().fetch(id)

        // Then:
        await expect(sut).rejects.toBeInstanceOf(RuntimeFailure)
      })

      it('should carry the message, the place and the original as cause, without the picked args', async () => {
        // Given:
        body.mockRejectedValue(error)

        // When:
        const sut = new Target().fetch(id)

        // Then:
        await expect(sut).rejects.toMatchObject({
          args: undefined,
          cause: error,
          message: error.message,
          method: 'fetch',
          sender: 'Target',
        })
      })

      it('should report it to the logger', async () => {
        // Given:
        body.mockRejectedValue(error)

        // When:
        await new Target().fetch(id).catch(() => undefined)

        // Then:
        expect(log).toHaveBeenCalledExactlyOnceWith({
          args: { id },
          cause: error,
          code: IssueCode.Runtime,
          level: 'error',
          message: error.message,
          method: 'fetch',
          name: 'RuntimeFailure',
          scope: 'global',
          sender: 'Target',
          stack: expect.any(String),
        })
      })

    })

    describe('when the method throws an issue of the library', () => {

      it('should rethrow the same issue', async () => {
        // Given:
        const issue = new RejectIssue({ message: faker.lorem.sentence() })

        body.mockRejectedValue(issue)

        // When:
        const sut = new Target().fetch(id)

        // Then:
        await expect(sut).rejects.toBe(issue)
      })

      it('should report it with the class and method names and the picked args', async () => {
        // Given:
        const issue = new RejectIssue({
          cause: error,
          message: faker.lorem.sentence(),
        })

        body.mockRejectedValue(issue)

        // When:
        await new Target().fetch(id).catch(() => undefined)

        // Then:
        expect(log).toHaveBeenCalledExactlyOnceWith({
          args: { id },
          cause: error,
          code: issue.code,
          level: 'error',
          message: issue.message,
          method: 'fetch',
          name: 'RejectIssue',
          scope: 'global',
          sender: 'Target',
          stack: issue.stack,
        })
      })

    })

    describe('when the issue is a failure naming its own place and args', () => {

      it('should report its sender and method and merge its args over the picked ones', async () => {
        // Given:
        const scope = faker.lorem.word()
        const own = faker.string.uuid()
        const failure = new NotFoundFailure({
          args: {
            id: own,
            scope,
          },
          method: 'find',
          sender: 'Repository',
        })

        body.mockRejectedValue(failure)

        // When:
        await new Target().fetch(id).catch(() => undefined)

        // Then:
        expect(log).toHaveBeenCalledWith(expect.objectContaining({
          args: {
            id: own,
            scope,
          },
          method: 'find',
          sender: 'Repository',
        }))
      })

    })

    describe('when the method picks no args and the failure has args', () => {

      it('should report the args of the failure', async () => {
        // Given:
        const args = { scope: faker.lorem.word() }

        body.mockRejectedValue(new NotFoundFailure({ args }))

        // When:
        await new Target().plain(id).catch(() => undefined)

        // Then:
        expect(log).toHaveBeenCalledWith(expect.objectContaining({ args }))
      })

    })

    describe('when a sync method throws', () => {

      it('should throw a RuntimeFailure carrying the original as cause', () => {
        // Given:
        body.mockImplementation(thrown(error))

        // When:
        const sut = () => new Target().read(id)

        // Then:
        expect(sut).toThrow(expect.objectContaining({
          cause: error,
          method: 'read',
          sender: 'Target',
        }))
      })

      it('should report it to the logger', () => {
        // Given:
        body.mockImplementation(thrown(error))

        // When:
        expect(() => new Target().read(id)).toThrow(RuntimeFailure)

        // Then:
        expect(log).toHaveBeenCalledOnce()
      })

    })

    describe('when resolve is given', () => {

      it('should resolve an async call to its result', async () => {
        // Given:
        body.mockRejectedValue(error)
        fallback.mockReturnValue(value)

        // When:
        const sut = await new Target().recover(id)

        // Then:
        expect(sut).toBe(value)
      })

      it('should hand it the issue', async () => {
        // Given:
        body.mockRejectedValue(error)

        // When:
        await new Target().recover(id)

        // Then:
        expect(fallback).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ cause: error }), id)
        expect(fallback.mock.calls[0]?.[0]).toBeInstanceOf(RuntimeFailure)
      })

      it('should hand it the arguments of an async call after the issue', async () => {
        // Given:
        body.mockRejectedValue(error)

        // When:
        await new Target().recover(id)

        // Then:
        expect(fallback).toHaveBeenCalledExactlyOnceWith(expect.any(RuntimeFailure), id)
      })

      it('should hand it the arguments of a sync call after the issue', () => {
        // Given:
        body.mockImplementation(thrown(error))

        // When:
        new Target().readOrRecover(id)

        // Then:
        expect(fallback).toHaveBeenCalledExactlyOnceWith(expect.any(RuntimeFailure), id)
      })

      it('should still report the issue', async () => {
        // Given:
        body.mockRejectedValue(error)

        // When:
        await new Target().recover(id)

        // Then:
        expect(log).toHaveBeenCalledOnce()
      })

      it('should return its result from a sync call', () => {
        // Given:
        body.mockImplementation(thrown(error))
        fallback.mockReturnValue(value)

        // When:
        const sut = new Target().readOrRecover(id)

        // Then:
        expect(sut).toBe(value)
      })

      it('should reject with what resolve throws', async () => {
        // Given:
        const own = new Error(faker.lorem.sentence())

        body.mockRejectedValue(error)
        fallback.mockImplementation(thrown(own))

        // When:
        const sut = new Target().recover(id)

        // Then:
        await expect(sut).rejects.toBe(own)
      })

    })

  })

  describe('edge cases', () => {

    describe('when logging is not set', () => {

      it('should NOT report the error', async () => {
        // Given:
        body.mockRejectedValue(error)

        // When:
        await new Target().quiet(id).catch(() => undefined)

        // Then:
        expect(log).not.toHaveBeenCalled()
      })

      it('should still reject with a RuntimeFailure', async () => {
        // Given:
        body.mockRejectedValue(error)

        // When:
        const sut = new Target().quiet(id)

        // Then:
        await expect(sut).rejects.toBeInstanceOf(RuntimeFailure)
      })

    })

    describe('when the operation was canceled', () => {

      it('should rethrow the cancel without reporting it', async () => {
        // Given:
        const cancel = new OperationCanceledIssue()

        body.mockRejectedValue(cancel)

        // When:
        const sut = new Target().fetch(id)

        // Then:
        await expect(sut).rejects.toBe(cancel)
        expect(log).not.toHaveBeenCalled()
      })

    })

    describe('when TryCatch decorators are nested', () => {

      it('should report the error once, from the innermost', async () => {
        // Given:
        body.mockRejectedValue(error)

        // When:
        await new Target().outer(id).catch(() => undefined)

        // Then:
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ method: 'fetch' }))
      })

      it('should reject the outer call with the inner issue', async () => {
        // Given:
        body.mockRejectedValue(error)

        // When:
        const sut = new Target().outer(id)

        // Then:
        await expect(sut).rejects.toMatchObject({
          cause: error,
          method: 'fetch',
        })
      })

    })

    describe('when the same issue is thrown again by a later call', () => {

      it('should NOT report it again', async () => {
        // Given:
        const issue = new RejectIssue()

        body.mockRejectedValue(issue)

        const target = new Target()

        await target.fetch(id).catch(() => undefined)

        // When:
        await target.fetch(id).catch(() => undefined)

        // Then:
        expect(log).toHaveBeenCalledOnce()
      })

    })

    describe('when the method is static', () => {

      it('should report the class name as sender', async () => {
        // Given:
        body.mockRejectedValue(error)

        // When:
        await Target.lookup(id).catch(() => undefined)

        // Then:
        expect(log).toHaveBeenCalledWith(expect.objectContaining({ sender: 'Target' }))
      })

    })

    describe('when the method is called without this', () => {

      it('should report unknown as sender', async () => {
        // Given:
        const { fetch } = Target.prototype

        body.mockRejectedValue(error)

        // When:
        await Reflect.apply(fetch, undefined, [id]).catch(() => undefined)

        // Then:
        expect(log).toHaveBeenCalledWith(expect.objectContaining({ sender: 'unknown' }))
      })

    })

    describe('when the thrown value is not an error', () => {

      it('should take its text as the message', async () => {
        // Given:
        body.mockRejectedValue(value)

        // When:
        const sut = new Target().fetch(id)

        // Then:
        await expect(sut).rejects.toMatchObject({
          cause: value,
          message: value,
        })
      })

    })

    describe('when logging.args throws', () => {

      it('should report without args', async () => {
        // Given:
        body.mockRejectedValue(error)

        // When:
        await new Target().picky(id).catch(() => undefined)

        // Then:
        expect(log).toHaveBeenCalledWith(expect.objectContaining({ args: undefined }))
      })

    })

    describe('when logging is turned off with logger: null', () => {

      it('should reject with the issue and report nothing', async () => {
        // Given:
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

        TsFoundation.setLogger({ logger: null })
        body.mockRejectedValue(error)

        // When:
        const sut = new Target().fetch(id)

        // Then:
        await expect(sut).rejects.toMatchObject({ cause: error })
        expect(log).not.toHaveBeenCalled()
        expect(consoleError).not.toHaveBeenCalled()
      })

    })

    describe('when no logger is set', () => {

      it('should report to the console', async () => {
        // Given:
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

        TsFoundation.setLogger({ logger: undefined })
        body.mockRejectedValue(error)

        // When:
        await new Target().fetch(id).catch(() => undefined)

        // Then:
        expect(consoleError).toHaveBeenCalledExactlyOnceWith(
          `Target.fetch RuntimeFailure: ${ error.message }`,
          expect.objectContaining({
            cause: error,
            scope: 'global',
          }),
        )
      })

    })

    describe('when the logger throws', () => {

      it('should reject with the method\'s issue', async () => {
        // Given:
        log.mockImplementation(thrown(new Error(faker.lorem.word())))
        body.mockRejectedValue(error)

        // When:
        const sut = new Target().fetch(id)

        // Then:
        await expect(sut).rejects.toMatchObject({ cause: error })
      })

    })

    describe('when used as a standard decorator', () => {

      it('should report the error with the method name', async () => {
        // Given:
        const run: Run = async function (this: object, key: string) {
          return body(key)
        }
        const sut = Method.TryCatch({ logging: true })(run, contextOf('run', run))

        body.mockRejectedValue(error)

        // When:
        await sut.call(new Target(), id).catch(() => undefined)

        // Then:
        expect(log).toHaveBeenCalledWith(expect.objectContaining({
          method: 'run',
          sender: 'Target',
        }))
      })

    })

  })

  describe('error paths', () => {

    describe('when the args are invalid', () => {

      /**
       * Args the types reject at compile time, called past the types to check the runtime guard.
       */
      it.each<[string, object]>([
        ['a resolve that is not a function', { resolve: 'value' }],
        ['logging other than true or an object', { logging: false }],
        ['logging as an array', { logging: [] }],
        ['logging args that is not a function', { logging: { args: 'id' } }],
        ['a logging level that does not exist', { logging: { fatal: true } }],
        ['a logging level that is not true or a filter', { logging: { error: 'all' } }],
        ['a logging level with two filters', { logging: { error: { if: () => true, where: [] } } }],
        ['a logging level whose where is not an array of classes', { logging: { warn: { where: ['Failure'] } } }],
        ['a logging level whose if is not a function', { logging: { debug: { if: true } } }],
        ['a logging level taking every issue below a set one', { logging: { debug: true, error: { if: () => true } } }],
        ['a logging level with an empty filter below a set one', { logging: { info: {}, warn: true } }],
        ['a transform that is not an array', { transform: () => undefined }],
        ['a transform holding a value that is not a function', { transform: ['Http.issueOf'] }],
      ])('should throw TypeFailure for %s', (_name, args) => {
        expect(() => Reflect.apply(Method.TryCatch, undefined, [args])).toThrow(TypeFailure)
      })

      it('should name the levels never reached', () => {
        // Given:
        const args = { logging: { debug: true, error: true, warn: { where: [NotFoundFailure] } } }
        const unreached = 'logging.warn, logging.error'
        const reason = 'logging.debug takes every issue, levels tried from debug up'

        // When:
        const sut = () => Reflect.apply(Method.TryCatch, undefined, [args])

        // Then:
        expect(sut).toThrow(`Method.TryCatch never reaches ${ unreached }: ${ reason }`)
      })

    })

  })

})
