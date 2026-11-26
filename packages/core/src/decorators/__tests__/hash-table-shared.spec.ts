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
import { keyOf } from '../lib/key'
import { SharedCacheArgs } from '../lib/method.types'

const SHARED = 'target.find'
const TTL_MS = 1_000

class Point {

  constructor (readonly x: number) {}

}

describe('Method.HashTable({ shared })', () => {

  let produce: Mock
  let cache: MemoryCacheStore
  let id: string
  let value: { name: string }
  let error: Error

  class Target {

    @Method.HashTable({
      shared: SHARED,
      ttl_ms: TTL_MS,
    })
    async find (...keys: unknown[]): Promise<unknown> {
      return produce(this, ...keys)
    }

    @Method.HashTable({
      by: (point: Point) => String(point.x),
      shared: SHARED,
      ttl_ms: TTL_MS,
    })
    async at (point: Point): Promise<unknown> {
      return produce(this, point)
    }

  }

  /**
   * A second process: another decorated method with the same shared key.
   */
  class OtherPod {

    @Method.HashTable({
      shared: SHARED,
      ttl_ms: TTL_MS,
    })
    async find (...keys: unknown[]): Promise<unknown> {
      return produce(this, ...keys)
    }

  }

  beforeEach(() => {
    produce = vi.fn()
    cache = new MemoryCacheStore()
    id = faker.string.uuid()
    value = { name: faker.string.alpha(10) }
    error = new Error(faker.lorem.word())

    TsFoundation.setStore({ cache })
  })

  afterEach(() => {
    TsFoundation.reset()
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when another process cached the result for the same arguments', () => {

      it('should return it without running the method', async () => {
        // Given:
        produce.mockResolvedValue(value)
        await new OtherPod().find(id, { page: 1 })

        // When:
        const sut = await new Target().find(id, { page: 1 })

        // Then:
        expect(sut).toEqual(value)
        expect(produce).toHaveBeenCalledOnce()
      })

      it('should match plain objects in any key order', async () => {
        // Given:
        produce.mockResolvedValue(value)
        await new OtherPod().find({
          a: 1,
          b: 2,
        })

        // When:
        await new Target().find({
          b: 2,
          a: 1,
        })

        // Then:
        expect(produce).toHaveBeenCalledOnce()
      })

    })

    describe('when the result is missing', () => {

      it('should run the method with the arguments', async () => {
        // Given:
        const target = new Target()

        produce.mockResolvedValue(value)

        // When:
        await target.find(id)

        // Then:
        expect(produce).toHaveBeenCalledExactlyOnceWith(target, id)
      })

      it('should store it under the shared key and the arguments\' key', async () => {
        // Given:
        const set = vi.spyOn(cache, 'set')

        produce.mockResolvedValue(value)

        // When:
        await new Target().find(id)

        // Then:
        expect(set).toHaveBeenCalledExactlyOnceWith({
          generation: '0',
          key: {
            id: keyOf([id], 'shared'),
            name: SHARED,
          },
          ttl_ms: TTL_MS,
          value: JSON.stringify({ value }),
        })
      })

    })

    describe('when the arguments differ', () => {

      it('should cache each on its own', async () => {
        // Given:
        produce.mockResolvedValueOnce(value).mockResolvedValue(faker.string.alpha(10))
        await new Target().find(id)

        // When:
        const sut = await new Target().find(faker.string.uuid())

        // Then:
        expect(sut).not.toEqual(value)
        expect(produce).toHaveBeenCalledTimes(2)
      })

    })

    describe('when calls are concurrent', () => {

      it('should share one promise for the same arguments', async () => {
        // Given:
        produce.mockResolvedValue(value)

        // When:
        const first = new Target().find(id)
        const sut = new Target().find(id)

        // Then:
        expect(sut).toBe(first)
        await expect(sut).resolves.toEqual(value)
      })

      it('should NOT share a promise across different arguments', async () => {
        // Given:
        produce.mockResolvedValue(value)

        // When:
        const first = new Target().find(id)
        const sut = new Target().find(faker.string.uuid())

        // Then:
        expect(sut).not.toBe(first)
        await Promise.all([first, sut])
        expect(produce).toHaveBeenCalledTimes(2)
      })

    })

  })

  describe('error paths', () => {

    describe('when an argument matches by identity', () => {

      it.each([
        ['a class instance', new Point(1)],
        ['a Map', new Map()],
        ['a function', () => undefined],
        ['a symbol', Symbol('a')],
        ['a nested class instance', { point: new Point(1) }],
      ])('should reject with TypeFailure for %s without running the method', async (_name, argument) => {
        await expect(new Target().find(argument)).rejects.toBeInstanceOf(TypeFailure)
        expect(produce).not.toHaveBeenCalled()
      })

    })

    describe('when the method rejects', () => {

      it('should NOT cache the rejection', async () => {
        // Given:
        produce.mockRejectedValueOnce(error).mockResolvedValue(value)
        await expect(new Target().find(id)).rejects.toBe(error)

        // When:
        const sut = await new Target().find(id)

        // Then:
        expect(sut).toEqual(value)
      })

    })

    describe('when no store is registered', () => {

      it('should reject with TypeFailure', async () => {
        // Given:
        TsFoundation.setStore({ cache: undefined })

        // When:
        const sut = new Target().find(id)

        // Then:
        await expect(sut).rejects.toBeInstanceOf(TypeFailure)
      })

    })

    describe('when the args are invalid', () => {

      const shared = 'target.invalid'

      /**
       * Args the overloads reject at compile time, called past the types to check the runtime guard.
       */
      it.each<[string, Partial<SharedCacheArgs>]>([
        ['an empty shared key', {
          shared: '',
          ttl_ms: TTL_MS,
        }],
        ['no ttl_ms', { shared }],
      ])('should throw TypeFailure for %s', (_name, args) => {
        expect(() => Reflect.apply(Method.HashTable, undefined, [args])).toThrow(TypeFailure)
      })

    })

  })

  describe('when by is given', () => {

    it('should store the result under the shared key with the value of by as id', async () => {
      // Given:
      const set = vi.spyOn(cache, 'set')

      produce.mockResolvedValue(value)

      // When:
      await new Target().at(new Point(1))

      // Then:
      await vi.waitFor(() => expect(set).toHaveBeenCalledWith(expect.objectContaining({
        key: {
          id: '1',
          name: SHARED,
        },
      })))
    })

    it('should accept an argument that matches by identity', async () => {
      // Given:
      produce.mockResolvedValue(value)

      // When:
      const sut = await new Target().at(new Point(1))

      // Then:
      expect(sut).toEqual(value)
    })

    it('should return the result another instance cached for the value', async () => {
      // Given:
      produce.mockResolvedValue(value)
      await new Target().at(new Point(1))

      // When:
      const sut = await new Target().at(new Point(1))

      // Then:
      expect(sut).toEqual(value)
      expect(produce).toHaveBeenCalledOnce()
    })

  })

})
