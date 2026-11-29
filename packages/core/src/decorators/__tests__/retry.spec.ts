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
  isFailure,
  IssueCode,
  IssueInstance,
  NotFoundFailure,
  OperationCanceledIssue,
  TypeFailure,
} from '../../exceptions'

import { contextOf } from './context'

type Run = (this: object) => Promise<string>

const COUNT = 2
const DELAY_MS = 100
const DOUBLE_DELAY_MS = DELAY_MS * 2
const MAX_DELAY_MS = 250

describe('Method.Retry', () => {

  let attempt: Mock
  let value: string
  let error: Error

  class Target {

    @Method.Retry({
      count: COUNT,
      delay_ms: DELAY_MS,
    })
    async run (): Promise<string> {
      return attempt(this)
    }

    @Method.Retry({
      count: 0,
      delay_ms: DELAY_MS,
    })
    async once (): Promise<string> {
      return attempt(this)
    }

    @Method.Retry({
      count: 3,
      delay_ms: DELAY_MS,
      exponential: true,
      max_delay_ms: MAX_DELAY_MS,
    })
    async backoff (): Promise<string> {
      return attempt(this)
    }

    @Method.Retry({
      count: COUNT,
      delay_ms: DELAY_MS,
      where: [ConnectionFailure],
    })
    async onlyListed (): Promise<string> {
      return attempt(this)
    }

    @Method.Retry({
      count: COUNT,
      delay_ms: DELAY_MS,
      if: isFailure,
    })
    async accepted (): Promise<string> {
      return attempt(this)
    }

    @Method.Retry({
      count: COUNT,
      delay_ms: DELAY_MS,
      where_not: [NotFoundFailure],
    })
    async allButListed (): Promise<string> {
      return attempt(this)
    }

  }

  beforeEach(() => {
    vi.useFakeTimers()
    attempt = vi.fn()
    value = faker.string.alpha(10)
    error = new Error(faker.lorem.word())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('when the first attempt succeeds', () => {

    it('should return its result without retrying', async () => {
      // Given:
      const target = new Target()

      attempt.mockResolvedValue(value)

      // When:
      const sut = await target.run()

      // Then:
      expect(sut).toBe(value)
      expect(attempt).toHaveBeenCalledExactlyOnceWith(target)
    })

  })

  describe('when an attempt fails', () => {

    it('should retry after delay_ms and return the first success', async () => {
      // Given: one failure, then a success
      const target = new Target()

      attempt.mockRejectedValueOnce(error).mockResolvedValue(value)

      // When:
      const sut = target.run()

      await vi.advanceTimersByTimeAsync(DELAY_MS - 1)

      // Then: no retry before delay_ms
      expect(attempt).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(1)
      await expect(sut).resolves.toBe(value)
      expect(attempt).toHaveBeenCalledTimes(2)
    })

    it('should rethrow the last error after count retries', async () => {
      // Given: every attempt fails
      const target = new Target()

      attempt.mockRejectedValue(error)

      // When:
      const sut = expect(target.run()).rejects.toBe(error)

      await vi.runAllTimersAsync()

      // Then:
      await sut
      expect(attempt).toHaveBeenCalledTimes(COUNT + 1)
    })

    it('should make one attempt with count: 0', async () => {
      // Given:
      const target = new Target()

      attempt.mockRejectedValue(error)

      // Then:
      await expect(target.once()).rejects.toBe(error)
      expect(attempt).toHaveBeenCalledTimes(1)
    })

  })

  describe('when exponential is set', () => {

    it('should double the wait on each retry up to max_delay_ms', async () => {
      // Given: the jitter at its maximum, every attempt fails
      const target = new Target()

      vi.spyOn(Math, 'random').mockReturnValue(1)
      attempt.mockRejectedValue(error)

      // When:
      const sut = expect(target.backoff()).rejects.toBe(error)

      // Then: waits 100, 200, then 250 (400 capped)
      await vi.advanceTimersByTimeAsync(DELAY_MS)
      expect(attempt).toHaveBeenCalledTimes(2)

      await vi.advanceTimersByTimeAsync(DOUBLE_DELAY_MS - 1)
      expect(attempt).toHaveBeenCalledTimes(2)

      await vi.advanceTimersByTimeAsync(1)
      expect(attempt).toHaveBeenCalledTimes(3)

      await vi.advanceTimersByTimeAsync(MAX_DELAY_MS)
      expect(attempt).toHaveBeenCalledTimes(4)

      await sut
    })

    it('should pick a random wait below the cap', async () => {
      // Given: the jitter at zero
      const target = new Target()

      vi.spyOn(Math, 'random').mockReturnValue(0)
      attempt.mockRejectedValueOnce(error).mockResolvedValue(value)

      // When:
      const sut = target.backoff()

      await vi.advanceTimersByTimeAsync(0)

      // Then:
      await expect(sut).resolves.toBe(value)
    })

  })

  describe('when where is set', () => {

    it('should retry an error of a listed class', async () => {
      // Given:
      const target = new Target()

      attempt.mockRejectedValueOnce(new ConnectionFailure()).mockResolvedValue(value)

      // When:
      const sut = target.onlyListed()

      await vi.advanceTimersByTimeAsync(DELAY_MS)

      // Then:
      await expect(sut).resolves.toBe(value)
    })

    it('should rethrow an unmatched error at once', async () => {
      // Given:
      const target = new Target()

      attempt.mockRejectedValue(error)

      // Then:
      await expect(target.onlyListed()).rejects.toBe(error)
      expect(attempt).toHaveBeenCalledTimes(1)
    })

  })

  describe('when where_not is set', () => {

    it('should retry an unmatched error', async () => {
      // Given:
      const target = new Target()

      attempt.mockRejectedValueOnce(error).mockResolvedValue(value)

      // When:
      const sut = target.allButListed()

      await vi.advanceTimersByTimeAsync(DELAY_MS)

      // Then:
      await expect(sut).resolves.toBe(value)
    })

    it('should rethrow a matched error at once', async () => {
      // Given:
      const target = new Target()
      const failure = new NotFoundFailure()

      attempt.mockRejectedValue(failure)

      // Then:
      await expect(target.allButListed()).rejects.toBe(failure)
      expect(attempt).toHaveBeenCalledTimes(1)
    })

  })

  describe('when if is set', () => {

    it('should retry an error the predicate accepts', async () => {
      // Given:
      const target = new Target()

      attempt.mockRejectedValueOnce(new NotFoundFailure()).mockResolvedValue(value)

      // When:
      const sut = target.accepted()

      await vi.advanceTimersByTimeAsync(DELAY_MS)

      // Then:
      await expect(sut).resolves.toBe(value)
    })

    it('should rethrow an error the predicate rejects at once', async () => {
      // Given:
      const target = new Target()

      attempt.mockRejectedValue(error)

      // Then:
      await expect(target.accepted()).rejects.toBe(error)
      expect(attempt).toHaveBeenCalledTimes(1)
    })

  })

  describe('when the attempt is canceled', () => {

    it.each([
      ['OperationCanceledIssue', new OperationCanceledIssue()],
      ['an issue with the cancel code', new IssueInstance({ code: IssueCode.OperationCanceled })],
    ])('should rethrow %s at once', async (_, cancel) => {
      // Given:
      const target = new Target()

      attempt.mockRejectedValue(cancel)

      // Then:
      await expect(target.run()).rejects.toBe(cancel)
      expect(attempt).toHaveBeenCalledTimes(1)
    })

  })

  describe('when more than one filter is given', () => {

    it('should throw TypeFailure for where and where_not', () => {
      expect(() => Method.Retry({
        where: [Error],
        // @ts-expect-error one filter at most
        where_not: [Error],
      })).toThrow(TypeFailure)
    })

    it('should throw TypeFailure for where and if', () => {
      expect(() => Method.Retry({
        where: [Error],
        // @ts-expect-error one filter at most
        if: isFailure,
      })).toThrow(TypeFailure)
    })

  })

  describe('when a filter is not of its type', () => {

    /**
     * Filters the types reject at compile time, called past the types to check the runtime guard.
     */
    it.each<[string, object]>([
      ['a where that is not an array', { where: Error }],
      ['a where holding a value that is not a class', { where: ['Error'] }],
      ['a where_not holding a value that is not a class', { where_not: [404] }],
      ['an if that is not a function', { if: true }],
    ])('should throw TypeFailure for %s', (_name, args) => {
      expect(() => Reflect.apply(Method.Retry, undefined, [args])).toThrow(TypeFailure)
    })

  })

  it('should keep the method name', () => {
    expect(new Target().run.name).toBe('run')
  })

  describe('when used as a standard decorator', () => {

    let sut: Run

    let owner: object

    beforeEach(() => {
      owner = {}

      const run: Run = async function (this: object) {
        return attempt(this)
      }

      sut = Method.Retry({
        count: COUNT,
        delay_ms: DELAY_MS,
      })(run, contextOf('run', run))
    })

    it('should retry after a failure', async () => {
      // Given:
      attempt.mockRejectedValueOnce(error).mockResolvedValue(value)

      // When:
      const result = sut.call(owner)

      await vi.advanceTimersByTimeAsync(DELAY_MS)

      // Then:
      await expect(result).resolves.toBe(value)
      expect(attempt).toHaveBeenLastCalledWith(owner)
    })

    it('should keep the method name', () => {
      expect(sut.name).toBe('run')
    })

  })

})
