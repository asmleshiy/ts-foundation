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
import { StoreFailure, TypeFailure } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryCacheStore, MemoryLockStore } from '../../stores'
import { SharedOnceArgs } from '../lib/method.types'

const SHARED = 'target.init'
const TTL_MS = 3_000
const DONE_TTL_MS = 60_000
const POLL_MS = 500
const MARKER = {
  id: 'done',
  name: SHARED,
}

type Pod = {
  expiring: () => Promise<void>
  init: (input?: string) => Promise<void>
  plain: () => Promise<void>
}

describe('Method.Once({ shared })', () => {

  let init: Mock
  let cache: MemoryCacheStore
  let lock: MemoryLockStore
  let value: string
  let error: Error

  /**
   * One process: each call declares the decorated methods anew, so their in-process state starts empty.
   */
  const podOf = (): Pod => {
    class Target {

      @Method.Once({
        shared: SHARED,
        ttl_ms: TTL_MS,
      })
      async init (input?: string): Promise<void> {
        await init(this, input)
      }

      @Method.Once({
        done_ttl_ms: DONE_TTL_MS,
        shared: SHARED,
        ttl_ms: TTL_MS,
      })
      async expiring (): Promise<void> {
        await init(this)
      }

      @Method.Once({ shared: 'target.plain' })
      plain (): Promise<void> {
        return init(this)
      }

    }

    return new Target()
  }

  beforeEach(() => {
    init = vi.fn()
    cache = new MemoryCacheStore()
    lock = new MemoryLockStore()
    value = faker.string.alpha(10)
    error = new Error(faker.lorem.word())

    TsFoundation.setup({
      stores: {
        cache,
        lock,
      },
    })
  })

  afterEach(() => {
    TsFoundation.setup({
      stores: {
        cache: undefined,
        lock: undefined,
      },
    })
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when no process has run it', () => {

      it('should run the method with its arguments and this', async () => {
        // Given:
        const pod = podOf()

        // When:
        const sut = await pod.init(value)

        // Then:
        expect(sut).toBeUndefined()
        expect(init).toHaveBeenCalledExactlyOnceWith(pod, value)
      })

      it('should leave the done marker', async () => {
        // When:
        await podOf().init()

        // Then:
        await expect(cache.get({ key: MARKER })).resolves.toBeDefined()
      })

    })

    describe('when the process has run it', () => {

      it('should resolve without running or reaching the store', async () => {
        // Given:
        const pod = podOf()

        await pod.init()

        const get = vi.spyOn(cache, 'get')

        // When:
        await pod.init()

        // Then:
        expect(init).toHaveBeenCalledOnce()
        expect(get).not.toHaveBeenCalled()
      })

    })

    describe('when another process has run it', () => {

      it('should resolve without running', async () => {
        // Given:
        await podOf().init()

        // When:
        await podOf().init()

        // Then:
        expect(init).toHaveBeenCalledOnce()
      })

    })

    describe('when another process finishes between the marker check and the lock', () => {

      it('should find the marker under the lock and resolve without running', async () => {
        // Given: the marker is there, but the first read misses it
        await podOf().init()
        vi.spyOn(cache, 'get').mockResolvedValueOnce(undefined)

        // When:
        await podOf().init()

        // Then:
        expect(init).toHaveBeenCalledOnce()
      })

    })

    describe('when calls in the process are concurrent', () => {

      it('should share one run', async () => {
        // Given:
        const pod = podOf()

        // When:
        const first = pod.init()
        const sut = pod.init()

        // Then:
        expect(sut).toBe(first)
        await sut
        expect(init).toHaveBeenCalledOnce()
      })

    })

    describe('when another process runs it', () => {

      it('should wait until it succeeds and resolve without running', async () => {
        // Given: another process inside its run
        vi.useFakeTimers()

        let finish: () => void = () => undefined

        init.mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve }))

        const running = podOf().init()

        await vi.advanceTimersByTimeAsync(0)

        // When:
        const sut = podOf().init()

        await vi.advanceTimersByTimeAsync(POLL_MS)
        finish()
        await running
        await vi.advanceTimersByTimeAsync(POLL_MS)

        // Then:
        await expect(sut).resolves.toBeUndefined()
        expect(init).toHaveBeenCalledOnce()
      })

      it('should run it once the other run rejects', async () => {
        // Given: another process inside a run that will reject
        vi.useFakeTimers()

        let fail: (reason: unknown) => void = () => undefined

        init.mockReturnValueOnce(new Promise<void>((_, reject) => { fail = reject }))

        const running = podOf().init()

        await vi.advanceTimersByTimeAsync(0)

        // When:
        const sut = podOf().init(value)

        fail(error)
        await expect(running).rejects.toBe(error)
        await vi.advanceTimersByTimeAsync(POLL_MS)

        // Then:
        await expect(sut).resolves.toBeUndefined()
        expect(init).toHaveBeenLastCalledWith(expect.anything(), value)
      })

    })

  })

  describe('edge cases', () => {

    describe('when done_ttl_ms has passed', () => {

      it('should run again', async () => {
        // Given:
        vi.useFakeTimers()

        const pod = podOf()

        await pod.expiring()

        // When:
        vi.advanceTimersByTime(DONE_TTL_MS)
        await pod.expiring()

        // Then:
        expect(init).toHaveBeenCalledTimes(2)
      })

    })

    describe('when ttl_ms is not given', () => {

      it('should hold the lease for 30 seconds', async () => {
        // Given:
        const acquire = vi.spyOn(lock, 'acquire')

        init.mockResolvedValue(undefined)

        // When:
        await podOf().plain()

        // Then:
        expect(acquire).toHaveBeenCalledExactlyOnceWith({
          key: { name: 'target.plain' },
          ttl_ms: 30_000,
        })
      })

    })

  })

  describe('error paths', () => {

    describe('when the method rejects', () => {

      it('should leave no marker so the next call runs again', async () => {
        // Given:
        const pod = podOf()

        init.mockRejectedValueOnce(error)
        await expect(pod.init()).rejects.toBe(error)

        // When:
        await pod.init()

        // Then:
        expect(init).toHaveBeenCalledTimes(2)
      })

    })

    describe('when the cache store fails to read', () => {

      it('should reject with StoreFailure without running', async () => {
        // Given:
        vi.spyOn(cache, 'get').mockRejectedValue(error)

        // When:
        const sut = podOf().init()

        // Then:
        await expect(sut).rejects.toBeInstanceOf(StoreFailure)
        expect(init).not.toHaveBeenCalled()
      })

    })

    describe('when the cache store fails to write the marker', () => {

      it('should reject with StoreFailure and release the lock', async () => {
        // Given:
        vi.spyOn(cache, 'set').mockRejectedValue(error)

        // When:
        const sut = podOf().init()

        // Then:
        await expect(sut).rejects.toBeInstanceOf(StoreFailure)
        await expect(lock.acquire({
          key: { name: SHARED },
          ttl_ms: TTL_MS,
        })).resolves.toBeDefined()
      })

    })

    describe('when the lock store fails', () => {

      it('should reject with StoreFailure without running', async () => {
        // Given:
        vi.spyOn(lock, 'acquire').mockRejectedValue(error)

        // When:
        const sut = podOf().init()

        // Then:
        await expect(sut).rejects.toBeInstanceOf(StoreFailure)
        expect(init).not.toHaveBeenCalled()
      })

    })

    describe('when a store is neither passed nor registered', () => {

      it.each(['cache', 'lock'])('should reject with TypeFailure without the %s store', async kind => {
        // Given:
        TsFoundation.setup({ stores: { [kind]: undefined } })

        // When:
        const sut = podOf().init()

        // Then:
        await expect(sut).rejects.toBeInstanceOf(TypeFailure)
        expect(init).not.toHaveBeenCalled()
      })

    })

    describe('when the method returns a non-promise', () => {

      it('should reject with TypeFailure', async () => {
        // Given:
        init.mockReturnValue(undefined)

        // When:
        const sut = podOf().plain()

        // Then:
        await expect(sut).rejects.toBeInstanceOf(TypeFailure)
      })

    })

    describe('when the args are invalid', () => {

      /**
       * Args the overloads reject at compile time, called past the types to check the runtime guard.
       */
      it.each<[string, Partial<SharedOnceArgs>]>([
        ['an empty shared key', { shared: '' }],
        ['stores without shared', { stores: { lock: new MemoryLockStore() } }],
        ['a zero ttl_ms', {
          shared: SHARED,
          ttl_ms: 0,
        }],
        ['a negative done_ttl_ms', {
          done_ttl_ms: -1,
          shared: SHARED,
        }],
      ])('should throw TypeFailure for %s', (_name, args) => {
        expect(() => Reflect.apply(Method.Once, undefined, [args])).toThrow(TypeFailure)
      })

    })

  })

})
