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
import { TypeFailure } from '../../exceptions'
import { TsFoundation } from '../../lifecycle'
import { MemoryCacheStore } from '../../stores'
import { Serializer } from '../lib/method.types'

const TTL_MS = 60_000

class Money {

  constructor (readonly cents: number) {}

  toString (): string {
    return `${ this.cents }c`
  }

}

const moneySerializer: Serializer<Money> = {
  decode: value => new Money(Number.parseInt(String(value), 10)),
  encode: money => money.toString(),
}

/**
 * @description Decodes only what `moneySerializer` encodes, a number of cents followed by `c`.
 */
const strictSerializer: Serializer<Money> = {
  decode: value => {
    if (typeof value !== 'string' || !value.endsWith('c')) throw new Error('stale shape')

    return moneySerializer.decode(value)
  },
  encode: moneySerializer.encode,
}

describe('Method.Instance and Method.HashTable with shared { key, decode, encode }', () => {

  let cache: MemoryCacheStore
  let body: Mock
  let shared: string
  let cents: number

  /**
   * One process: each call declares the decorated methods anew, so only the store is shared.
   */
  const podOf = (serializer: Serializer<Money> = moneySerializer) => {
    class Rates {

      @Method.Instance({
        shared: {
          key: shared,
          ...serializer,
        },
        ttl_ms: TTL_MS,
      })
      async rate (): Promise<Money> {
        return body()
      }

      @Method.HashTable({
        shared: {
          key: `${ shared }.by-currency`,
          ...serializer,
        },
        ttl_ms: TTL_MS,
      })
      async rateOf (currency: string): Promise<Money> {
        return body(currency)
      }

    }

    return new Rates()
  }

  const storedValue = async (): Promise<string | undefined> => (await cache.get({ key: { name: shared } })).value

  beforeEach(() => {
    cache = new MemoryCacheStore()
    body = vi.fn()
    shared = `rates.${ faker.string.alpha(8) }`
    cents = faker.number.int({
      max: 10_000,
      min: 1,
    })
    body.mockImplementation(async () => new Money(cents))
    TsFoundation.setStore({ cache })
  })

  afterEach(() => {
    TsFoundation.reset()
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when a result is cached', () => {

      it('should store what encode gives', async () => {
        // When:
        await podOf().rate()

        // Then:
        await expect(storedValue()).resolves.toBe(JSON.stringify({ value: `${ cents }c` }))
      })

      it('should return the decoded copy on the miss, an instance', async () => {
        // When:
        const result = await podOf().rate()

        // Then:
        expect(result).toBeInstanceOf(Money)
        expect(result.cents).toBe(cents)
      })

      it('should return an instance to another process from the store', async () => {
        // Given:
        await podOf().rate()

        // When:
        const result = await podOf().rate()

        // Then:
        expect(result).toBeInstanceOf(Money)
        expect(result.cents).toBe(cents)
        expect(body).toHaveBeenCalledOnce()
      })

      it('should do the same per arguments in HashTable', async () => {
        // Given:
        const currency = faker.finance.currencyCode()

        await podOf().rateOf(currency)

        // When:
        const result = await podOf().rateOf(currency)

        // Then:
        expect(result).toBeInstanceOf(Money)
        expect(body).toHaveBeenCalledExactlyOnceWith(currency)
      })

      it('should take decode and encode in the function form', async () => {
        // Given:
        const sut = Fn.Instance({
          shared: {
            key: shared,
            ...moneySerializer,
          },
          ttl_ms: TTL_MS,
        })(async (): Promise<Money> => body())

        // When:
        const result = await sut()

        // Then:
        expect(result).toBeInstanceOf(Money)
      })

    })

  })

  describe('edge cases', () => {

    describe('when a stored value fails to decode', () => {

      it('should count as a miss and replace the entry', async () => {
        // Given:
        await cache.set({
          key: { name: shared },
          ttl_ms: TTL_MS,
          value: JSON.stringify({ value: 'stale' }),
        })

        // When:
        const result = await podOf(strictSerializer).rate()

        // Then:
        expect(body).toHaveBeenCalledOnce()
        expect(result.cents).toBe(cents)
        await expect(storedValue()).resolves.toBe(JSON.stringify({ value: `${ cents }c` }))
      })

    })

    describe('when a result fails to encode', () => {

      it('should return it uncached', async () => {
        // Given:
        const broken: Serializer<Money> = {
          decode: moneySerializer.decode,
          encode: () => {
            throw new Error('no encoding')
          },
        }

        // When:
        const result = await podOf(broken).rate()

        // Then:
        expect(result.cents).toBe(cents)
        await expect(storedValue()).resolves.toBeUndefined()
      })

    })

    describe('when the stored copy of a fresh result fails to decode', () => {

      it('should return the result itself', async () => {
        // Given:
        const raw = new Money(cents)
        const failing: Serializer<Money> = {
          decode: () => {
            throw new Error('no decoding')
          },
          encode: moneySerializer.encode,
        }

        body.mockResolvedValue(raw)

        // When:
        const result = await podOf(failing).rate()

        // Then:
        expect(result).toBe(raw)
      })

    })

  })

  describe('error paths', () => {

    describe('when shared is invalid', () => {

      it.each<[string, unknown]>([
        ['null', null],
        ['a number', 42],
        ['an object without a key', { decode: String }],
        ['an object with an empty key', { key: '' }],
        ['an object with a hash tag in its key', { key: '{rates}' }],
        ['decode without encode', {
          decode: String,
          key: 'rates',
        }],
        ['encode without decode', {
          encode: String,
          key: 'rates',
        }],
        ['an encode that is no function', {
          decode: String,
          encode: 'json',
          key: 'rates',
        }],
      ])('should throw TypeFailure for %s', (_case, given) => {
        expect(() => Reflect.apply(Method.Instance, undefined, [{
          shared: given,
          ttl_ms: TTL_MS,
        }])).toThrow(TypeFailure)
      })

    })

    describe('when shared is { key } alone', () => {

      it('should store results as JSON gives them', async () => {
        // Given:
        const sut = Fn.Instance({
          shared: { key: shared },
          ttl_ms: TTL_MS,
        })(async (): Promise<Money> => body())

        // When:
        const result = await sut()

        // Then:
        expect(result).not.toBeInstanceOf(Money)
        expect(result).toEqual({ cents })
      })

    })

  })

})
