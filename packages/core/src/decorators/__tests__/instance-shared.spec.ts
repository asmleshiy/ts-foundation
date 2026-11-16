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
import { TypeFailure } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryCacheStore } from '../../stores'
import { SharedCacheArgs } from '../lib/method.types'

const SHARED = 'target.load'
const TTL_MS = 1_000

const explicit = new MemoryCacheStore()

describe('Method.Instance({ shared })', () => {

  let produce: Mock
  let cache: MemoryCacheStore
  let value: { name: string }
  let error: Error

  class Target {

    @Method.Instance({
      shared: SHARED,
      ttl_ms: TTL_MS,
    })
    async load (): Promise<unknown> {
      return produce(this)
    }

    @Method.Instance({
      shared: 'target.explicit',
      store: explicit,
      ttl_ms: TTL_MS,
    })
    async explicit (): Promise<unknown> {
      return produce(this)
    }

    @Method.Instance({
      shared: 'target.plain',
      ttl_ms: TTL_MS,
    })
    plain (): Promise<unknown> {
      return produce(this)
    }

  }

  /**
   * A second process: another decorated method with the same shared key.
   */
  class OtherPod {

    @Method.Instance({
      shared: SHARED,
      ttl_ms: TTL_MS,
    })
    async load (): Promise<unknown> {
      return produce(this)
    }

  }

  beforeEach(() => {
    produce = vi.fn()
    cache = new MemoryCacheStore()
    value = { name: faker.string.alpha(10) }
    error = new Error(faker.lorem.word())

    TsFoundation.setup({ stores: { cache } })
  })

  afterEach(() => {
    TsFoundation.setup({ stores: { cache: undefined } })
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when another instance cached the result', () => {

      it('should return it without running the method', async () => {
        // Given:
        produce.mockResolvedValue(value)
        await new Target().load()

        // When:
        const sut = await new Target().load()

        // Then:
        expect(sut).toEqual(value)
        expect(produce).toHaveBeenCalledOnce()
      })

    })

    describe('when another process cached the result', () => {

      it('should return it without running the method', async () => {
        // Given:
        produce.mockResolvedValue(value)
        await new OtherPod().load()

        // When:
        const sut = await new Target().load()

        // Then:
        expect(sut).toEqual(value)
        expect(produce).toHaveBeenCalledOnce()
      })

    })

    describe('when the result is missing', () => {

      it('should store it under the shared key for ttl_ms', async () => {
        // Given:
        const set = vi.spyOn(cache, 'set')

        produce.mockResolvedValue(value)

        // When:
        await new Target().load()

        // Then:
        expect(set).toHaveBeenCalledExactlyOnceWith({
          key: { name: SHARED },
          ttl_ms: TTL_MS,
          value: JSON.stringify({ value }),
        })
      })

      it('should return the decoded copy of what was stored', async () => {
        // Given:
        const at = faker.date.recent()

        produce.mockResolvedValue({ at })

        // When:
        const sut = await new Target().load()

        // Then:
        expect(sut).toEqual({ at: at.toISOString() })
      })

    })

    describe('when calls are concurrent', () => {

      it('should run the method once and share the promise', async () => {
        // Given:
        produce.mockResolvedValue(value)

        // When:
        const first = new Target().load()
        const sut = new Target().load()

        // Then:
        expect(sut).toBe(first)
        await expect(sut).resolves.toEqual(value)
        expect(produce).toHaveBeenCalledOnce()
      })

    })

    describe('when store is passed', () => {

      it('should use it instead of the registered one', async () => {
        // Given:
        const get = vi.spyOn(cache, 'get')

        produce.mockResolvedValue(value)

        // When:
        await new Target().explicit()

        // Then:
        await expect(explicit.get({ key: { name: 'target.explicit' } })).resolves.toBe(JSON.stringify({ value }))
        expect(get).not.toHaveBeenCalled()
      })

    })

  })

  describe('edge cases', () => {

    describe('when ttl_ms has passed', () => {

      it('should run the method again', async () => {
        // Given:
        vi.useFakeTimers()
        produce.mockResolvedValue(value)
        await new Target().load()

        // When:
        vi.advanceTimersByTime(TTL_MS)
        await new Target().load()

        // Then:
        expect(produce).toHaveBeenCalledTimes(2)
      })

    })

    describe('when the method rejects', () => {

      it('should NOT cache the rejection', async () => {
        // Given:
        produce.mockRejectedValueOnce(error).mockResolvedValue(value)
        await expect(new Target().load()).rejects.toBe(error)

        // When:
        const sut = await new Target().load()

        // Then:
        expect(sut).toEqual(value)
        expect(produce).toHaveBeenCalledTimes(2)
      })

    })

    describe('when JSON cannot encode the result', () => {

      it('should return it without storing it', async () => {
        // Given:
        const set = vi.spyOn(cache, 'set')
        const big = { count: 1n }

        produce.mockResolvedValue(big)

        // When:
        const sut = await new Target().load()

        // Then:
        expect(sut).toBe(big)
        expect(set).not.toHaveBeenCalled()
      })

    })

    describe('when the stored text is not an envelope', () => {

      it('should run the method and overwrite it', async () => {
        // Given:
        await cache.set({
          key: { name: SHARED },
          value: faker.lorem.word(),
        })
        produce.mockResolvedValue(value)

        // When:
        const sut = await new Target().load()

        // Then:
        expect(sut).toEqual(value)
        await expect(cache.get({ key: { name: SHARED } })).resolves.toBe(JSON.stringify({ value }))
      })

    })

  })

  describe('error paths', () => {

    describe('when the store fails to read', () => {

      it('should run the method and return its result', async () => {
        // Given:
        vi.spyOn(cache, 'get').mockRejectedValue(error)
        produce.mockResolvedValue(value)

        // When:
        const sut = await new Target().load()

        // Then:
        expect(sut).toEqual(value)
      })

    })

    describe('when the store fails to write', () => {

      it('should return the result', async () => {
        // Given:
        vi.spyOn(cache, 'set').mockRejectedValue(error)
        produce.mockResolvedValue(value)

        // When:
        const sut = await new Target().load()

        // Then:
        expect(sut).toEqual(value)
      })

    })

    describe('when no store is passed nor registered', () => {

      it('should reject with TypeFailure without running the method', async () => {
        // Given:
        TsFoundation.setup({ stores: { cache: undefined } })

        // When:
        const sut = new Target().load()

        // Then:
        await expect(sut).rejects.toBeInstanceOf(TypeFailure)
        expect(produce).not.toHaveBeenCalled()
      })

    })

    describe('when the method returns a non-promise', () => {

      it('should reject with TypeFailure', async () => {
        // Given:
        produce.mockReturnValue(value)

        // When:
        const sut = new Target().plain()

        // Then:
        await expect(sut).rejects.toBeInstanceOf(TypeFailure)
      })

    })

    describe('when the args are invalid', () => {

      /**
       * Args the overloads reject at compile time, called past the types to check the runtime guard.
       */

      const store = new MemoryCacheStore()
      const shared = 'target.invalid'

      it.each<[string, Partial<SharedCacheArgs>]>([
        ['an empty shared key', {
          shared: '',
          ttl_ms: TTL_MS,
        }],
        ['no ttl_ms', { shared }],
        ['a zero ttl_ms', {
          shared,
          ttl_ms: 0,
        }],
        ['store without shared', {
          store,
          ttl_ms: TTL_MS,
        }],
      ])('should throw TypeFailure for %s', (_name, args) => {
        expect(() => Reflect.apply(Method.Instance, undefined, [args])).toThrow(TypeFailure)
      })

    })

  })

})
