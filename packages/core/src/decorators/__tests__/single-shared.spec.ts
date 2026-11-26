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
import { OperationAbortedIssue, StoreFailure, TypeFailure } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryLockStore } from '../../stores'
import { SharedSingleArgs } from '../lib/method.types'

const SHARED = 'target.run'
const TTL_MS = 3_000

describe('Method.Single({ shared })', () => {

  let produce: Mock
  let lock: MemoryLockStore
  let value: string
  let error: Error
  let gate: Promise<void>
  let open: () => void

  class Target {

    @Method.Single({
      shared: SHARED,
      ttl_ms: TTL_MS,
    })
    async run (input?: string): Promise<string | undefined> {
      return produce(this, input)
    }

    @Method.Single({
      error: true,
      shared: SHARED,
      ttl_ms: TTL_MS,
    })
    async pull (): Promise<string> {
      return produce(this)
    }

    @Method.Single({
      by: (account: string) => account,
      shared: SHARED,
      ttl_ms: TTL_MS,
    })
    async sync (account: string): Promise<string | undefined> {
      return produce(this, account)
    }

    @Method.Single({ shared: 'target.defaults' })
    async defaults (): Promise<void> {
      await produce(this)
    }

    @Method.Single({
      shared: 'target.plain',
      ttl_ms: TTL_MS,
    })
    plain (): Promise<void> {
      return produce(this)
    }

  }

  /**
   * A second process: another decorated method with the same shared key.
   */
  class OtherPod {

    @Method.Single({
      shared: SHARED,
      ttl_ms: TTL_MS,
    })
    async run (): Promise<string | undefined> {
      return produce(this)
    }

    @Method.Single({
      by: (account: string) => account,
      shared: SHARED,
      ttl_ms: TTL_MS,
    })
    async sync (account: string): Promise<string | undefined> {
      return produce(this, account)
    }

  }

  const isFree = async (name: string): Promise<boolean> => {
    const token = await lock.acquire({
      key: { name },
      ttl_ms: TTL_MS,
    })

    return token !== undefined
  }

  beforeEach(() => {
    produce = vi.fn()
    lock = new MemoryLockStore()
    value = faker.string.alpha(10)
    error = new Error(faker.lorem.word())
    gate = new Promise(resolve => { open = resolve })

    TsFoundation.setStore({ lock })
  })

  afterEach(() => {
    open()
    TsFoundation.reset()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when the key is free', () => {

      it('should run the method with its arguments and return its result', async () => {
        // Given:
        const target = new Target()

        produce.mockResolvedValue(value)

        // When:
        const sut = await target.run(value)

        // Then:
        expect(sut).toBe(value)
        expect(produce).toHaveBeenCalledExactlyOnceWith(target, value)
      })

      it('should release the lock when the method resolves', async () => {
        // Given:
        produce.mockResolvedValue(value)

        // When:
        await new Target().run()

        // Then:
        await expect(isFree(SHARED)).resolves.toBe(true)
      })

    })

    describe('when another process runs it', () => {

      it('should resolve to undefined without running', async () => {
        // Given:
        produce.mockReturnValueOnce(gate.then(() => value))

        const running = new OtherPod().run()

        await vi.waitFor(() => expect(produce).toHaveBeenCalledOnce())

        // When:
        const sut = await new Target().run()

        // Then:
        expect(sut).toBeUndefined()
        expect(produce).toHaveBeenCalledOnce()

        open()
        await running
      })

      it('should reject with OperationAbortedIssue with error: true', async () => {
        // Given:
        produce.mockReturnValueOnce(gate.then(() => value))

        const running = new OtherPod().run()

        await vi.waitFor(() => expect(produce).toHaveBeenCalledOnce())

        // When:
        const sut = new Target().pull()

        // Then:
        await expect(sut).rejects.toBeInstanceOf(OperationAbortedIssue)

        open()
        await running
      })

    })

    describe('when another instance in the process runs it', () => {

      it('should skip without reaching the store', async () => {
        // Given:
        const acquire = vi.spyOn(lock, 'acquire')

        produce.mockReturnValueOnce(gate.then(() => value))

        const running = new Target().run()

        // When:
        const sut = await new Target().run()

        // Then:
        expect(sut).toBeUndefined()
        expect(acquire).toHaveBeenCalledOnce()

        open()
        await running
      })

    })

    describe('when the previous run ended', () => {

      it('should run again', async () => {
        // Given:
        produce.mockResolvedValue(value)
        await new OtherPod().run()

        // When:
        await new Target().run()

        // Then:
        expect(produce).toHaveBeenCalledTimes(2)
      })

    })

  })

  describe('edge cases', () => {

    describe('when the method outlives ttl_ms', () => {

      it('should keep the key held', async () => {
        // Given:
        vi.useFakeTimers()
        produce.mockReturnValueOnce(gate.then(() => value))

        const running = new Target().run()

        // When:
        await vi.advanceTimersByTimeAsync(TTL_MS * 3)

        // Then:
        await expect(isFree(SHARED)).resolves.toBe(false)

        open()
        await running
      })

    })

    describe('when ttl_ms is not given', () => {

      it('should hold the lease for 30 seconds', async () => {
        // Given:
        const acquire = vi.spyOn(lock, 'acquire')

        // When:
        await new Target().defaults()

        // Then:
        expect(acquire).toHaveBeenCalledExactlyOnceWith({
          key: { name: 'target.defaults' },
          ttl_ms: 30_000,
        })
      })

    })

  })

  describe('error paths', () => {

    describe('when the method rejects', () => {

      it('should reject with its error and release the lock', async () => {
        // Given:
        produce.mockRejectedValue(error)

        // When:
        const sut = new Target().run()

        // Then:
        await expect(sut).rejects.toBe(error)
        await expect(isFree(SHARED)).resolves.toBe(true)
      })

    })

    describe('when the store fails', () => {

      it('should reject with StoreFailure without running', async () => {
        // Given:
        vi.spyOn(lock, 'acquire').mockRejectedValue(error)

        // When:
        const sut = new Target().run()

        // Then:
        await expect(sut).rejects.toBeInstanceOf(StoreFailure)
        expect(produce).not.toHaveBeenCalled()
      })

      it('should let the next call try again', async () => {
        // Given:
        vi.spyOn(lock, 'acquire').mockRejectedValueOnce(error)
        await expect(new Target().run()).rejects.toBeInstanceOf(StoreFailure)
        produce.mockResolvedValue(value)

        // When:
        const sut = await new Target().run()

        // Then:
        expect(sut).toBe(value)
      })

    })

    describe('when no store is registered', () => {

      it('should reject with TypeFailure without running', async () => {
        // Given:
        TsFoundation.setStore({ lock: undefined })

        // When:
        const sut = new Target().run()

        // Then:
        await expect(sut).rejects.toBeInstanceOf(TypeFailure)
        expect(produce).not.toHaveBeenCalled()
      })

    })

    describe('when the method returns a non-promise', () => {

      it('should reject with TypeFailure and release the lock', async () => {
        // Given:
        produce.mockReturnValue(undefined)

        // When:
        const sut = new Target().plain()

        // Then:
        await expect(sut).rejects.toBeInstanceOf(TypeFailure)
        await expect(isFree('target.plain')).resolves.toBe(true)
      })

    })

    describe('when the args are invalid', () => {

      /**
       * Args the overloads reject at compile time, called past the types to check the runtime guard.
       */
      it.each<[string, Partial<SharedSingleArgs>]>([
        ['an empty shared key', { shared: '' }],
        ['a zero ttl_ms', {
          shared: SHARED,
          ttl_ms: 0,
        }],
      ])('should throw TypeFailure for %s', (_name, args) => {
        expect(() => Reflect.apply(Method.Single, undefined, [args])).toThrow(TypeFailure)
      })

    })

  })

  describe('when by is given', () => {

    it('should take the lease under the shared key with the group as id', async () => {
      // Given:
      const acquire = vi.spyOn(lock, 'acquire')

      produce.mockResolvedValue(value)

      // When:
      await new Target().sync('a')

      // Then:
      expect(acquire).toHaveBeenCalledWith({
        key: {
          id: 'a',
          name: SHARED,
        },
        ttl_ms: TTL_MS,
      })
    })

    it('should skip a call of a group another process runs', async () => {
      // Given: group a runs in another process
      produce.mockReturnValueOnce(gate.then(() => value))

      const running = new OtherPod().sync('a')

      await vi.waitFor(() => expect(produce).toHaveBeenCalledOnce())

      // When:
      const sut = await new Target().sync('a')

      // Then:
      expect(sut).toBeUndefined()
      open()
      await expect(running).resolves.toBe(value)
    })

    it('should run a call of another group', async () => {
      // Given: group a runs in another process
      produce.mockReturnValueOnce(gate.then(() => value))

      const running = new OtherPod().sync('a')

      await vi.waitFor(() => expect(produce).toHaveBeenCalledOnce())
      produce.mockResolvedValue('b')

      // When:
      const sut = await new Target().sync('b')

      // Then:
      expect(sut).toBe('b')
      open()
      await running
    })

  })

})
