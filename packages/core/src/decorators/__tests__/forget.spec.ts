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

import { Fn, Method } from '..'
import { StoreFailure, TypeFailure } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryCacheStore } from '../../stores'
import { ForgetArgs } from '../lib/method.types'

const SHARED = 'target.find'
const TTL_MS = 60_000

describe('Method.forget', () => {

  let produce: Mock
  let cache: MemoryCacheStore
  let id: string
  let value: string
  let error: Error
  let gate: Promise<void>
  let release: () => void

  class Target {

    @Method.HashTable({
      by: (key: string) => key,
      shared: SHARED,
      ttl_ms: TTL_MS,
    })
    async find (key: string): Promise<string> {
      return produce(key)
    }

    @Method.Instance({
      shared: 'target.load',
      ttl_ms: TTL_MS,
    })
    async load (): Promise<string> {
      return produce()
    }

  }

  const storedOf = async (key: string): Promise<string | undefined> => (await cache.get({
    key: {
      id: key,
      name: SHARED,
    },
  })).value

  /**
   * A run that waits for `release` before it resolves with `result`.
   */
  const slowly = (result: string) => async (): Promise<string> => {
    await gate

    return result
  }

  beforeEach(() => {
    produce = vi.fn()
    cache = new MemoryCacheStore()
    id = faker.string.uuid()
    value = faker.string.alpha(10)
    error = new Error(faker.lorem.word())
    gate = new Promise(resolve => { release = resolve })

    TsFoundation.setStore({ cache })
  })

  afterEach(() => {
    release()
    TsFoundation.reset()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when an entry of HashTable({ shared, by }) is forgotten', () => {

      it('should run the method again on the next call', async () => {
        // Given:
        const target = new Target()

        produce.mockResolvedValueOnce(faker.string.alpha(10)).mockResolvedValueOnce(value)
        await target.find(id)

        // When:
        await Method.forget({
          id,
          shared: SHARED,
        })

        // Then:
        await expect(target.find(id)).resolves.toBe(value)
        expect(produce).toHaveBeenCalledTimes(2)
      })

      it('should keep the entries of other ids', async () => {
        // Given:
        const target = new Target()
        const other = faker.string.uuid()

        produce.mockResolvedValue(value)
        await target.find(other)

        // When:
        await Method.forget({
          id,
          shared: SHARED,
        })

        // Then:
        await expect(storedOf(other)).resolves.toBeDefined()
      })

    })

    describe('when the value of Instance({ shared }) is forgotten', () => {

      it('should run the method again on the next call', async () => {
        // Given:
        const target = new Target()

        produce.mockResolvedValueOnce(faker.string.alpha(10)).mockResolvedValueOnce(value)
        await target.load()

        // When:
        await Method.forget({ shared: 'target.load' })

        // Then:
        await expect(target.load()).resolves.toBe(value)
      })

    })

  })

  describe('edge cases', () => {

    describe('when a run started before the forget', () => {

      it('should NOT store its result', async () => {
        // Given: a run in flight
        produce.mockImplementation(slowly(value))

        const running = new Target().find(id)

        await vi.waitFor(() => expect(produce).toHaveBeenCalled())

        // When:
        await Method.forget({
          id,
          shared: SHARED,
        })
        release()

        // Then:
        await running
        await expect(storedOf(id)).resolves.toBeUndefined()
      })

      it('should give its result to the calls that joined it before', async () => {
        // Given: a run in flight and a call that joined it
        produce.mockImplementation(slowly(value))

        const target = new Target()
        const running = target.find(id)
        const joined = target.find(id)

        // When:
        await Method.forget({
          id,
          shared: SHARED,
        })
        release()

        // Then:
        await running
        await expect(joined).resolves.toBe(value)
      })

      it('should start a new run for a call made after the forget', async () => {
        // Given: a run in flight
        produce.mockImplementationOnce(slowly(faker.string.alpha(10))).mockResolvedValueOnce(value)

        const target = new Target()
        const running = target.find(id)

        await vi.waitFor(() => expect(produce).toHaveBeenCalled())

        // When:
        await Method.forget({
          id,
          shared: SHARED,
        })

        const sut = target.find(id)

        release()
        await running

        // Then:
        await expect(sut).resolves.toBe(value)
        expect(produce).toHaveBeenCalledTimes(2)
      })

      it('should store the result of a run started after the forget', async () => {
        // Given:
        produce.mockResolvedValue(value)
        await Method.forget({
          id,
          shared: SHARED,
        })

        // When:
        await new Target().find(id)

        // Then:
        await expect(storedOf(id)).resolves.toBeDefined()
      })

    })

    describe('when the entry is missing', () => {

      it('should resolve', async () => {
        await expect(Method.forget({
          id,
          shared: SHARED,
        })).resolves.toBeUndefined()
      })

    })

    describe('when a scope is given', () => {

      it('should drop the entry from the store of the scope', async () => {
        // Given:
        const scoped = new MemoryCacheStore()
        const scope = TsFoundation.newScope({ name: faker.string.alpha(10) })
        const remove = vi.spyOn(scoped, 'delete')

        scope.setStore({ cache: scoped })

        // When:
        await scope.Method.forget({
          id,
          shared: SHARED,
        })

        // Then:
        expect(remove).toHaveBeenCalledExactlyOnceWith({
          key: {
            id,
            name: SHARED,
          },
        })
      })

    })

    it('should be the same function as Fn.forget', () => {
      expect(Fn.forget).toBe(Method.forget)
    })

  })

  describe('error paths', () => {

    describe('when the store fails', () => {

      it('should reject with StoreFailure caused by the store error', async () => {
        // Given:
        vi.spyOn(cache, 'delete').mockRejectedValue(error)

        // When:
        const sut = Method.forget({
          id,
          shared: SHARED,
        })

        // Then:
        await expect(sut).rejects.toBeInstanceOf(StoreFailure)
        await expect(sut).rejects.toHaveProperty('cause', error)
      })

    })

    describe('when no store is registered', () => {

      it('should reject with TypeFailure', async () => {
        // Given:
        TsFoundation.reset()

        // When:
        const sut = Method.forget({ shared: SHARED })

        // Then:
        await expect(sut).rejects.toBeInstanceOf(TypeFailure)
      })

    })

    describe('when the args are invalid', () => {

      /**
       * Args the types reject, passed past them to check the runtime guard.
       */
      it.each<[string, Partial<ForgetArgs> | undefined]>([
        ['no args', undefined],
        ['no shared', {}],
        ['an empty shared', { shared: '' }],
        ['a shared with braces', { shared: '{a}' }],
        ['an id that is not a string', {
          id: 1 as unknown as string,
          shared: SHARED,
        }],
      ])('should reject with TypeFailure for %s', async (_name, args) => {
        await expect(Reflect.apply(Method.forget, undefined, [args])).rejects.toBeInstanceOf(TypeFailure)
      })

    })

  })

})
