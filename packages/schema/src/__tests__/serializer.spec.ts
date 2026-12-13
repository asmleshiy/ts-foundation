import { faker } from '@faker-js/faker'
import { Fn } from '@ts-foundation/core/decorators'
import { TypeFailure, ValidationFailure } from '@ts-foundation/core/exceptions'
import { TsFoundation } from '@ts-foundation/core/lifecycle'
import { MemoryCacheStore } from '@ts-foundation/core/stores'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  Mock,
  vi,
} from 'vitest'

import { Field, Schema } from '..'

const AT = '2026-01-02T03:04:05.000Z'
const TTL_MS = 60_000

class User {

  @Field.String()
  name: string

  @Field.Date()
  born_at: Date

}

describe('Schema.serializer', () => {

  let name: string

  beforeEach(() => {
    name = faker.person.firstName()
  })

  describe('happy path', () => {

    describe('when of is a class', () => {

      it('should encode an instance into plain JSON', () => {
        // Given:
        const sut = Schema.serializer({ of: User })
        const user = Schema.parse({
          of: User,
          value: {
            born_at: AT,
            name,
          },
        })

        // When:
        const result = sut.encode(user)

        // Then:
        expect(result).toStrictEqual({
          born_at: AT,
          name,
        })
      })

      it('should decode plain JSON into an instance', () => {
        // Given:
        const sut = Schema.serializer({ of: User })

        // When:
        const result = sut.decode({
          born_at: AT,
          name,
        })

        // Then:
        expect(result).toBeInstanceOf(User)
        expect(result.born_at).toEqual(new Date(AT))
      })

    })

    describe('when of is a field', () => {

      it('should round trip a Date', () => {
        // Given:
        const sut = Schema.serializer({ of: Field.Date() })

        // When:
        const result = sut.encode(new Date(AT))

        // Then:
        expect(result).toBe(AT)
        expect(sut.decode(result)).toEqual(new Date(AT))
      })

      it('should round trip an Array of classes', () => {
        // Given:
        const sut = Schema.serializer({ of: Field.Array({ of: User }) })
        const users = sut.decode([{
          born_at: AT,
          name,
        }])

        // When:
        const result = sut.encode(users)

        // Then:
        expect(users[0]).toBeInstanceOf(User)
        expect(result).toStrictEqual([{
          born_at: AT,
          name,
        }])
      })

      it('should round trip a Record of dates', () => {
        // Given:
        const sut = Schema.serializer({ of: Field.Record({ of: Field.Date() }) })

        // When:
        const result = sut.encode({ due: new Date(AT) })

        // Then:
        expect(result).toStrictEqual({ due: AT })
        expect(sut.decode(result)).toEqual({ due: new Date(AT) })
      })

    })

  })

  describe('error paths', () => {

    describe('when a stored value has another shape', () => {

      it('should throw ValidationFailure with its issues', () => {
        // Given:
        const sut = Schema.serializer({ of: User })

        // When:
        const call = (): User => sut.decode({ name: 42 })

        // Then:
        expect(call).toThrow(ValidationFailure)
        expect(call).toThrow(expect.objectContaining({
          args: {
            issues: [
              expect.objectContaining({ path: 'name' }),
              expect.objectContaining({ path: 'born_at' }),
            ],
          },
          message: 'The stored value is invalid',
        }))
      })

    })

    describe('when of is no field or class', () => {

      it('should throw TypeFailure', () => {
        expect(() => Reflect.apply(Schema.serializer, undefined, [{ of: 'User' }])).toThrow(TypeFailure)
      })

    })

  })

})

describe('Schema.serializer in a shared cache', () => {

  let cache: MemoryCacheStore
  let body: Mock
  let shared: string

  /**
   * One process: a wrapper of its own, sharing only the cache store.
   */
  const processOf = (): () => Promise<User> => Fn.Instance({
    shared: {
      key: shared,
      ...Schema.serializer({ of: User }),
    },
    ttl_ms: TTL_MS,
  })(async (): Promise<User> => body())

  beforeEach(() => {
    cache = new MemoryCacheStore()
    body = vi.fn()
    shared = `users.${ faker.string.alpha(8) }`
    body.mockImplementation(async () => Schema.parse({
      of: User,
      value: {
        born_at: AT,
        name: 'Ann',
      },
    }))
    TsFoundation.setStore({ cache })
  })

  afterEach(() => {
    TsFoundation.reset()
    vi.resetAllMocks()
  })

  it('should give another process an instance from the store', async () => {
    // Given:
    await processOf()()

    // When:
    const result = await processOf()()

    // Then:
    expect(result).toBeInstanceOf(User)
    expect(result.born_at).toEqual(new Date(AT))
    expect(body).toHaveBeenCalledOnce()
  })

  it('should count an entry of an older shape as a miss and replace it', async () => {
    // Given:
    await cache.set({
      key: { name: shared },
      ttl_ms: TTL_MS,
      value: JSON.stringify({ value: { full_name: 'Ann' } }),
    })

    // When:
    const result = await processOf()()

    // Then:
    expect(result).toBeInstanceOf(User)
    expect(body).toHaveBeenCalledOnce()
    await expect(cache.get({ key: { name: shared } })).resolves.toEqual({
      generation: '0',
      value: JSON.stringify({
        value: {
          name: 'Ann',
          born_at: AT,
        },
      }),
    })
  })

})
