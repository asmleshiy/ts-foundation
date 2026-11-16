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

import { contextOf } from './context'

type Run = (this: object) => string

const TTL_MS = 1_000

describe('Method.Instance', () => {

  let produce: Mock
  let value: string
  let error: Error

  class Target {

    @Method.Instance()
    get (input?: string): unknown {
      return produce(this, input)
    }

    @Method.Instance()
    async load (): Promise<unknown> {
      return produce(this)
    }

    @Method.Instance({ ttl_ms: TTL_MS })
    expiring (): unknown {
      return produce(this)
    }

    @Method.Instance({ ttl_ms: TTL_MS })
    async expiringAsync (): Promise<unknown> {
      return produce(this)
    }

    @Method.Instance()
    static shared (): unknown {
      return produce(this)
    }

  }

  beforeEach(() => {
    produce = vi.fn()
    value = faker.string.alpha(10)
    error = new Error(faker.lorem.word())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.resetAllMocks()
  })

  describe('when the method is sync', () => {

    it('should return the first result on every call', () => {
      // Given:
      const target = new Target()

      produce.mockReturnValueOnce(value).mockReturnValue(faker.string.alpha(10))

      // When:
      target.get()

      const sut = target.get()

      // Then:
      expect(sut).toBe(value)
      expect(produce).toHaveBeenCalledExactlyOnceWith(target, undefined)
    })

    it('should ignore the arguments of later calls', () => {
      // Given:
      const target = new Target()

      produce.mockImplementation((_, input) => input)
      target.get(value)

      // When:
      const sut = target.get(faker.string.alpha(10))

      // Then:
      expect(sut).toBe(value)
    })

    it.each([0, '', false, null, undefined])('should cache the falsy result %j', falsy => {
      // Given:
      const target = new Target()

      produce.mockReturnValue(falsy)
      target.get()

      // When:
      const sut = target.get()

      // Then:
      expect(sut).toBe(falsy)
      expect(produce).toHaveBeenCalledTimes(1)
    })

    it('should NOT cache a throw', () => {
      // Given: the first call throws
      const target = new Target()

      produce.mockImplementationOnce(() => { throw error }).mockReturnValue(value)
      expect(() => target.get()).toThrow(error)

      // When:
      const sut = target.get()

      // Then:
      expect(sut).toBe(value)
      expect(produce).toHaveBeenCalledTimes(2)
    })

  })

  describe('when the method is async', () => {

    it('should run once for concurrent calls and share the promise', async () => {
      // Given:
      const target = new Target()

      produce.mockResolvedValue(value)

      // When:
      const first = target.load()
      const sut = target.load()

      // Then:
      expect(sut).toBe(first)
      await expect(sut).resolves.toBe(value)
      expect(produce).toHaveBeenCalledTimes(1)
    })

    it('should cache a resolved null', async () => {
      // Given:
      const target = new Target()

      produce.mockResolvedValue(null)
      await target.load()

      // When:
      const sut = await target.load()

      // Then:
      expect(sut).toBeNull()
      expect(produce).toHaveBeenCalledTimes(1)
    })

    it('should drop a rejection so the next call runs again', async () => {
      // Given: the first call rejects
      const target = new Target()

      produce.mockRejectedValueOnce(error).mockResolvedValue(value)
      await expect(target.load()).rejects.toBe(error)

      // When:
      const sut = await target.load()

      // Then:
      expect(sut).toBe(value)
      expect(produce).toHaveBeenCalledTimes(2)
    })

  })

  describe('when called on different instances', () => {

    it('should cache per instance', () => {
      // Given:
      const a = new Target()
      const b = new Target()

      produce.mockImplementation(self => self)

      // When:
      a.get()

      const sut = b.get()

      // Then:
      expect(sut).toBe(b)
      expect(produce).toHaveBeenCalledTimes(2)
    })

  })

  describe('when the method is static', () => {

    it('should cache per class', () => {
      // Given:
      produce.mockReturnValue(value)
      Target.shared()

      // When:
      const sut = Target.shared()

      // Then:
      expect(sut).toBe(value)
      expect(produce).toHaveBeenCalledExactlyOnceWith(Target)
    })

  })

  describe('when ttl_ms is set', () => {

    beforeEach(() => {
      vi.useFakeTimers()
    })

    it('should keep the result until ttl_ms has passed', () => {
      // Given:
      const target = new Target()

      produce.mockReturnValue(value)
      target.expiring()

      // When:
      vi.advanceTimersByTime(TTL_MS - 1)
      target.expiring()

      // Then:
      expect(produce).toHaveBeenCalledTimes(1)
    })

    it('should run the method again once ttl_ms has passed', () => {
      // Given:
      const target = new Target()

      produce.mockReturnValue(value)
      target.expiring()

      // When:
      vi.advanceTimersByTime(TTL_MS)
      target.expiring()

      // Then:
      expect(produce).toHaveBeenCalledTimes(2)
    })

    it('should count ttl_ms from when the promise resolved', async () => {
      // Given: a promise resolving after TTL_MS
      const target = new Target()

      produce.mockImplementation(() => new Promise(resolve => setTimeout(() => resolve(value), TTL_MS)))

      const first = target.expiringAsync()

      // When: shared while pending, then fresh for TTL_MS after resolving
      await vi.advanceTimersByTimeAsync(TTL_MS)
      await expect(target.expiringAsync()).resolves.toBe(value)
      await vi.advanceTimersByTimeAsync(TTL_MS - 1)

      const sut = target.expiringAsync()

      // Then:
      expect(sut).toBe(first)
      expect(produce).toHaveBeenCalledTimes(1)
    })

  })

  it('should keep the method name', () => {
    expect(new Target().get.name).toBe('get')
  })

  describe('when used as a standard decorator', () => {

    let sut: Run

    let owner: object

    beforeEach(() => {
      owner = {}

      const run: Run = function (this: object) {
        return produce(this)
      }

      sut = Method.Instance()(run, contextOf('run', run))
    })

    it('should return the first result on every call', () => {
      // Given:
      produce.mockReturnValueOnce(value).mockReturnValue(faker.string.alpha(10))
      sut.call(owner)

      // When:
      const result = sut.call(owner)

      // Then:
      expect(result).toBe(value)
      expect(produce).toHaveBeenCalledExactlyOnceWith(owner)
    })

    it('should keep the method name', () => {
      expect(sut.name).toBe('run')
    })

  })

})
