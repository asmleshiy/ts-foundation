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

import { contextOf } from './context'

type Run = (this: object, key: unknown) => string

const TTL_MS = 1_000

class Point {

  constructor (readonly x: number) {}

}

describe('Method.HashTable', () => {

  let produce: Mock
  let value: string
  let error: Error

  class Target {

    @Method.HashTable()
    get (...keys: unknown[]): unknown {
      return produce(this, ...keys)
    }

    @Method.HashTable()
    async load (key: string): Promise<unknown> {
      return produce(this, key)
    }

    @Method.HashTable({ ttl_ms: TTL_MS })
    expiring (key: string): unknown {
      return produce(this, key)
    }

    @Method.HashTable({ by: (point: Point) => String(point.x) })
    at (point: Point, label: string): unknown {
      return produce(this, point, label)
    }

    @Method.HashTable({ by: (point: Point) => point.x as unknown as string })
    numbered (point: Point): unknown {
      return produce(this, point)
    }

    @Method.HashTable()
    static shared (key: string): unknown {
      return produce(this, key)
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

  describe('when called with the same arguments', () => {

    it('should return the cached result', () => {
      // Given:
      const target = new Target()

      produce.mockReturnValueOnce(value).mockReturnValue(faker.string.alpha(10))
      target.get('a', 1)

      // When:
      const sut = target.get('a', 1)

      // Then:
      expect(sut).toBe(value)
      expect(produce).toHaveBeenCalledExactlyOnceWith(target, 'a', 1)
    })

    it.each([
      [
        'plain objects in any key order',
        {
          a: 1,
          b: {
            x: 1,
            y: 2,
          },
        },
        {
          b: {
            y: 2,
            x: 1,
          },
          a: 1,
        },
      ],
      ['equal arrays', [1, [2, 3]], [1, [2, 3]]],
      ['NaN', NaN, NaN],
      ['dates with the same time', new Date(0), new Date(0)],
    ])('should match %s', (_, first, second) => {
      // Given:
      const target = new Target()

      target.get(first)

      // When:
      target.get(second)

      // Then:
      expect(produce).toHaveBeenCalledTimes(1)
    })

    it('should match the same class instance', () => {
      // Given:
      const target = new Target()
      const point = new Point(1)

      target.get(point)

      // When:
      target.get(point)

      // Then:
      expect(produce).toHaveBeenCalledTimes(1)
    })

  })

  describe('when called with different arguments', () => {

    it.each([
      ['a number and a string', 1, '1'],
      ['undefined and a string', undefined, 'undefined'],
      ['null and a string', null, 'null'],
      ['a bigint and a number', 1n, 1],
      ['a boolean and a string', true, 'true'],
      ['a date and its time', new Date(0), 0],
      ['arrays in another order', [1, 2], [2, 1]],
      ['equal instances of a class', new Point(1), new Point(1)],
    ])('should NOT match %s', (_, first, second) => {
      // Given:
      const target = new Target()

      target.get(first)

      // When:
      target.get(second)

      // Then:
      expect(produce).toHaveBeenCalledTimes(2)
    })

    it('should key every argument, not only the first', () => {
      // Given:
      const target = new Target()

      produce.mockImplementation((_, first, second) => `${ first }:${ second }`)
      target.get('k', 1)

      // When:
      const sut = target.get('k', 2)

      // Then:
      expect(sut).toBe('k:2')
    })

  })

  describe('when the argument is circular', () => {

    it('should throw TypeFailure without running the method', () => {
      // Given:
      const target = new Target()
      const circular: Record<string, unknown> = {}

      circular.self = circular

      // Then:
      expect(() => target.get(circular)).toThrow(TypeFailure)
      expect(produce).not.toHaveBeenCalled()
    })

    it('should accept the same object twice when it is not circular', () => {
      // Given:
      const target = new Target()
      const shared = { a: 1 }

      produce.mockReturnValue(value)

      // When:
      const sut = target.get([shared, shared])

      // Then:
      expect(sut).toBe(value)
    })

  })

  describe('when the method throws', () => {

    it('should NOT cache the throw', () => {
      // Given: the first call throws
      const target = new Target()

      produce.mockImplementationOnce(() => { throw error }).mockReturnValue(value)
      expect(() => target.get('k')).toThrow(error)

      // When:
      const sut = target.get('k')

      // Then:
      expect(sut).toBe(value)
    })

  })

  describe('when the method is async', () => {

    it('should run once for concurrent calls with the same arguments', async () => {
      // Given:
      const target = new Target()

      produce.mockResolvedValue(value)

      // When:
      const first = target.load('k')
      const sut = target.load('k')

      // Then:
      expect(sut).toBe(first)
      await expect(sut).resolves.toBe(value)
      expect(produce).toHaveBeenCalledTimes(1)
    })

    it('should drop a rejection so the next call runs again', async () => {
      // Given: the first call rejects
      const target = new Target()

      produce.mockRejectedValueOnce(error).mockResolvedValue(value)
      await expect(target.load('k')).rejects.toBe(error)

      // When:
      const sut = await target.load('k')

      // Then:
      expect(sut).toBe(value)
    })

  })

  describe('when called on different instances', () => {

    it('should cache per instance', () => {
      // Given:
      const a = new Target()
      const b = new Target()

      produce.mockImplementation(self => self)
      a.get('k')

      // When:
      const sut = b.get('k')

      // Then:
      expect(sut).toBe(b)
    })

  })

  describe('when the method is static', () => {

    it('should cache per class', () => {
      // Given:
      const key = faker.string.uuid()

      Target.shared(key)

      // When:
      Target.shared(key)

      // Then:
      expect(produce).toHaveBeenCalledExactlyOnceWith(Target, key)
    })

  })

  describe('when ttl_ms is set', () => {

    beforeEach(() => {
      vi.useFakeTimers()
    })

    it('should keep the result until ttl_ms has passed', () => {
      // Given:
      const target = new Target()

      target.expiring('k')

      // When:
      vi.advanceTimersByTime(TTL_MS - 1)
      target.expiring('k')

      // Then:
      expect(produce).toHaveBeenCalledTimes(1)
    })

    it('should run the method again once ttl_ms has passed', () => {
      // Given:
      const target = new Target()

      target.expiring('k')

      // When:
      vi.advanceTimersByTime(TTL_MS)
      target.expiring('k')

      // Then:
      expect(produce).toHaveBeenCalledTimes(2)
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

      const run: Run = function (this: object, key: unknown) {
        return produce(this, key)
      }

      sut = Method.HashTable()(run, contextOf('run', run))
    })

    it('should return the cached result for the same arguments', () => {
      // Given:
      produce.mockReturnValueOnce(value).mockReturnValue(faker.string.alpha(10))
      sut.call(owner, { a: 1 })

      // When:
      const result = sut.call(owner, { a: 1 })

      // Then:
      expect(result).toBe(value)
      expect(produce).toHaveBeenCalledExactlyOnceWith(owner, { a: 1 })
    })

    it('should keep the method name', () => {
      expect(sut.name).toBe('run')
    })

  })

  describe('when by is given', () => {

    it('should key the entry by its value, whatever the other arguments', () => {
      // Given:
      const target = new Target()

      produce.mockReturnValueOnce(value).mockReturnValue(faker.string.alpha(10))
      target.at(new Point(1), 'a')

      // When:
      const sut = target.at(new Point(1), 'b')

      // Then:
      expect(sut).toBe(value)
      expect(produce).toHaveBeenCalledOnce()
    })

    it('should keep an entry per value', () => {
      // Given:
      const target = new Target()

      target.at(new Point(1), 'a')

      // When:
      target.at(new Point(2), 'a')

      // Then:
      expect(produce).toHaveBeenCalledTimes(2)
    })

    it('should keep entries per instance', () => {
      // Given:
      new Target().at(new Point(1), 'a')

      // When:
      new Target().at(new Point(1), 'a')

      // Then:
      expect(produce).toHaveBeenCalledTimes(2)
    })

    it('should throw TypeFailure when by returns no string', () => {
      // Given:
      const target = new Target()

      // When:
      const sut = (): unknown => target.numbered(new Point(1))

      // Then:
      expect(sut).toThrow(TypeFailure)
      expect(produce).not.toHaveBeenCalled()
    })

  })

})
