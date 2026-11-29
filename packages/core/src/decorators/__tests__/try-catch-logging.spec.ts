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
  ConnectionFailure,
  FailureInstance,
  Http404NotFoundFailure,
  Http503ServiceUnavailableFailure,
  isFailure,
  IssueInstance,
  IssueTransformer,
  NotFoundFailure,
} from '../../exceptions'
import { Logger, TsFoundation } from '../../lifecycle'
import { Http } from '../../operators'

class VendorError extends Error {}

/**
 * @description An HTTP client's error, as axios gives it: the response with its status and data.
 */
const responseError = (status: number): Error => Object.assign(new Error(faker.lorem.sentence()), {
  request: {},
  response: {
    data: { reason: faker.lorem.word() },
    status,
  },
})

describe('Method.TryCatch transform and logging', () => {

  let body: Mock
  let log: Mock
  let logger: Logger
  let id: string
  let error: Error

  const rejected = async (call: Promise<unknown>): Promise<unknown> => call.then(() => undefined, (e: unknown) => e)

  beforeEach(() => {
    body = vi.fn()
    log = vi.fn()
    logger = { log }
    id = faker.string.uuid()
    error = new VendorError(faker.lorem.sentence())

    TsFoundation.setLogger({ logger })
  })

  afterEach(() => {
    TsFoundation.reset()
    vi.resetAllMocks()
  })

  describe('transform', () => {

    describe('when a transformer of the decorator recognises the error', () => {

      it('should reject with the issue it returns', async () => {
        // Given:
        const issue = new ConnectionFailure()

        class Target {

          @Method.TryCatch({ transform: [() => issue] })
          async fetch (): Promise<string> {
            return body()
          }

        }

        body.mockRejectedValue(error)

        // When:
        const sut = new Target().fetch()

        // Then:
        await expect(sut).rejects.toBe(issue)
      })

      it('should hand it the caught error', async () => {
        // Given:
        const transformer = vi.fn()

        class Target {

          @Method.TryCatch({ transform: [transformer] })
          async fetch (): Promise<string> {
            return body()
          }

        }

        body.mockRejectedValue(error)

        // When:
        await rejected(new Target().fetch())

        // Then:
        expect(transformer).toHaveBeenCalledExactlyOnceWith(error)
      })

    })

    describe('when the scope has transformers', () => {

      it('should reject with the issue of the scope\'s transformer', async () => {
        // Given:
        class Target {

          @Method.TryCatch()
          async fetch (): Promise<string> {
            return body()
          }

        }

        TsFoundation.setTransformers({ transformers: [Http.issueOf] })
        body.mockRejectedValue(responseError(503))

        // When:
        const sut = new Target().fetch()

        // Then:
        await expect(sut).rejects.toBeInstanceOf(Http503ServiceUnavailableFailure)
      })

      it('should try the decorator\'s transformers first', async () => {
        // Given:
        const own = new ConnectionFailure()

        class Target {

          @Method.TryCatch({ transform: [() => own] })
          async fetch (): Promise<string> {
            return body()
          }

        }

        TsFoundation.setTransformers({ transformers: [Http.issueOf] })
        body.mockRejectedValue(responseError(503))

        // When:
        const sut = new Target().fetch()

        // Then:
        await expect(sut).rejects.toBe(own)
      })

    })

    describe('when several transformers recognise the error', () => {

      it('should reject with the first one\'s issue', async () => {
        // Given:
        const first = new ConnectionFailure()

        class Target {

          @Method.TryCatch({ transform: [() => undefined, () => first, () => new NotFoundFailure()] })
          async fetch (): Promise<string> {
            return body()
          }

        }

        body.mockRejectedValue(error)

        // When:
        const sut = new Target().fetch()

        // Then:
        await expect(sut).rejects.toBe(first)
      })

    })

    describe('when the method throws an issue of the library', () => {

      it('should NOT hand it to a transformer', async () => {
        // Given:
        const transformer = vi.fn()

        class Target {

          @Method.TryCatch({ transform: [transformer] })
          async fetch (): Promise<string> {
            return body()
          }

        }

        body.mockRejectedValue(new NotFoundFailure())

        // When:
        await rejected(new Target().fetch())

        // Then:
        expect(transformer).not.toHaveBeenCalled()
      })

    })

    describe('when no transformer recognises the error', () => {

      it('should reject with a FailureInstance carrying the error as cause', async () => {
        // Given:
        class Target {

          @Method.TryCatch({ transform: [Http.issueOf] })
          async fetch (): Promise<string> {
            return body()
          }

        }

        body.mockRejectedValue(error)

        // When:
        const sut = await rejected(new Target().fetch())

        // Then:
        expect(sut).toBeInstanceOf(FailureInstance)
        expect(sut).toHaveProperty('cause', error)
      })

    })

    describe('when a transformer throws or returns a value that is not an issue', () => {

      /**
       * Transformers the types reject at compile time, passed past the types to check the runtime guard.
       */
      it.each<[string, (e: unknown) => unknown]>([
        ['throws', () => {
          throw new Error(faker.lorem.word())
        }],
        ['returns a plain error', () => new Error(faker.lorem.word())],
      ])('should try the next one when it %s', async (_name, broken) => {
        // Given:
        const issue = new ConnectionFailure()

        class Target {

          @Method.TryCatch({ transform: [broken as IssueTransformer, () => issue] })
          async fetch (): Promise<string> {
            return body()
          }

        }

        body.mockRejectedValue(error)

        // When:
        const sut = new Target().fetch()

        // Then:
        await expect(sut).rejects.toBe(issue)
      })

    })

    describe('when Retry stacks above a TryCatch that transforms', () => {

      it('should retry the precise failure the transformer gives', async () => {
        // Given:
        class Target {

          @Method.Retry({
            count: 1,
            delay_ms: 0,
            where: [Http503ServiceUnavailableFailure],
          })
          @Method.TryCatch({ transform: [Http.issueOf] })
          async fetch (): Promise<string> {
            return body()
          }

        }

        body
          .mockRejectedValueOnce(responseError(503))
          .mockResolvedValueOnce(id)

        // When:
        const sut = await new Target().fetch()

        // Then:
        expect(sut).toBe(id)
        expect(body).toHaveBeenCalledTimes(2)
      })

    })

  })

  describe('logging by level', () => {

    class Target {

      @Method.TryCatch({
        logging: {
          args: (key: string) => ({ id: key }),
          debug: true,
          error: { where_not: [Http404NotFoundFailure] },
        },
      })
      async fetch (key: string): Promise<string> {
        return body(key)
      }

      @Method.TryCatch({
        logging: {
          warn: { where: [ConnectionFailure] },
        },
      })
      async warned (key: string): Promise<string> {
        return body(key)
      }

      @Method.TryCatch({
        logging: {
          args: (key: string) => ({ id: key }),
        },
      })
      async picked (key: string): Promise<string> {
        return body(key)
      }

      @Method.TryCatch({
        logging: {
          error: {
            if: () => {
              throw new Error(faker.lorem.word())
            },
          },
        },
      })
      async broken (key: string): Promise<string> {
        return body(key)
      }

      @Method.TryCatch({
        logging: {
          info: { if: isFailure },
          warn: true,
        },
      })
      async both (key: string): Promise<string> {
        return body(key)
      }

    }

    describe('when an issue matches the most severe level', () => {

      it('should report it once, at that level, with the picked args', async () => {
        // Given:
        body.mockRejectedValue(new Http503ServiceUnavailableFailure())

        // When:
        await rejected(new Target().fetch(id))

        // Then:
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          args: { id },
          level: 'error',
          name: 'Http503ServiceUnavailableFailure',
        }))
      })

    })

    describe('when an issue matches a lower level only', () => {

      it('should report it once, at that level', async () => {
        // Given:
        body.mockRejectedValue(new Http404NotFoundFailure())

        // When:
        await rejected(new Target().fetch(id))

        // Then:
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ level: 'debug' }))
      })

    })

    describe('when an issue matches several levels', () => {

      it('should report it once, at the most severe whatever the key order', async () => {
        // Given:
        body.mockRejectedValue(new ConnectionFailure())

        // When:
        await rejected(new Target().both(id))

        // Then:
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ level: 'warn' }))
      })

    })

    describe('when an issue matches no level', () => {

      it('should NOT report it', async () => {
        // Given:
        body.mockRejectedValue(new NotFoundFailure())

        // When:
        await rejected(new Target().warned(id))

        // Then:
        expect(log).not.toHaveBeenCalled()
      })

      it('should NOT mark it as reported', async () => {
        // Given:
        body.mockRejectedValue(new NotFoundFailure())

        // When:
        const sut = await rejected(new Target().warned(id))

        // Then:
        expect(sut).toHaveProperty('reported', false)
      })

      it('should NOT pick args', async () => {
        // Given:
        const args = vi.fn()

        class Picker {

          @Method.TryCatch({
            logging: {
              args,
              error: { where: [ConnectionFailure] },
            },
          })
          async fetch (): Promise<string> {
            return body()
          }

        }

        body.mockRejectedValue(new NotFoundFailure())

        // When:
        await rejected(new Picker().fetch())

        // Then:
        expect(args).not.toHaveBeenCalled()
      })

    })

    describe('when logging sets args and no level', () => {

      it('should report every issue at error', async () => {
        // Given:
        body.mockRejectedValue(new NotFoundFailure())

        // When:
        await rejected(new Target().picked(id))

        // Then:
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          args: { id },
          level: 'error',
        }))
      })

    })

    describe('when a level\'s if throws', () => {

      it('should neither match nor hide the method\'s issue', async () => {
        // Given:
        const issue = new IssueInstance()

        body.mockRejectedValue(issue)

        // When:
        const sut = await rejected(new Target().broken(id))

        // Then:
        expect(sut).toBe(issue)
        expect(log).not.toHaveBeenCalled()
      })

    })

    describe('when an outer TryCatch reports what the inner one left', () => {

      it('should report it once, from the outer', async () => {
        // Given:
        class Outer {

          @Method.TryCatch({ logging: true })
          async run (key: string): Promise<string> {
            return new Target().warned(key)
          }

        }

        body.mockRejectedValue(new NotFoundFailure())

        // When:
        await rejected(new Outer().run(id))

        // Then:
        expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          method: 'run',
          sender: 'Outer',
        }))
      })

    })

  })

  describe('the picked args', () => {

    describe('when the issue is thrown', () => {

      it('should keep the issue\'s own args', async () => {
        // Given:
        const args = { scope: faker.lorem.word() }

        class Target {

          @Method.TryCatch({
            logging: {
              args: (key: string) => ({ id: key }),
            },
          })
          async fetch (key: string): Promise<string> {
            return body(key)
          }

        }

        body.mockRejectedValue(new NotFoundFailure({ args }))

        // When:
        const sut = await rejected(new Target().fetch(id))

        // Then:
        expect(sut).toHaveProperty('args', args)
      })

    })

  })

  describe('issue.reported', () => {

    describe('when TryCatch reports the issue', () => {

      it('should be true', async () => {
        // Given:
        class Target {

          @Method.TryCatch({ logging: true })
          async fetch (): Promise<string> {
            return body()
          }

        }

        body.mockRejectedValue(error)

        // When:
        const sut = await rejected(new Target().fetch())

        // Then:
        expect(sut).toHaveProperty('reported', true)
      })

    })

  })

})
