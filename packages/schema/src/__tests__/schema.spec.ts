import { faker } from '@faker-js/faker'
import { Http400ValidationFailure } from '@ts-foundation/core/exceptions'
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { Field, Schema } from '..'

describe('Schema', () => {

  const built = vi.fn()

  let name: string
  let age: number

  class User {

    @Field.String() name: string

    @Field.Int() age: number

    constructor () {
      built()
    }

  }

  beforeEach(() => {
    built.mockReset()
    name = faker.person.firstName()
    age = faker.number.int({
      max: 99,
      min: 1,
    })
  })

  describe('happy path', () => {

    describe('when the input is valid', () => {

      it('should return an instance of the class without running its constructor', () => {
        // When:
        const result = Schema.parse({
          of: User,
          value: {
            age,
            name,
          },
        })

        // Then:
        expect(result).toBeInstanceOf(User)
        expect(result).toEqual({
          age,
          name,
        })
        expect(built).not.toHaveBeenCalled()
      })

      it('should leave out the keys the class does not declare', () => {
        // When:
        const result = Schema.parse({
          of: User,
          value: {
            age,
            extra: faker.lorem.word(),
            name,
          },
        })

        // Then:
        expect(result).not.toHaveProperty('extra')
      })

      it('should return the instance from safeParse', () => {
        expect(Schema.safeParse({
          of: User,
          value: {
            age: String(age),
            name,
          },
        })).toEqual({
          success: true,
          value: {
            age,
            name,
          },
        })
      })

    })

  })

  describe('error paths', () => {

    describe('when fields are invalid', () => {

      it('should report every issue', () => {
        expect(Schema.safeParse({
          of: User,
          value: { age: 'old' },
        })).toEqual({
          issues: [
            {
              code: 'required',
              message: 'Required',
              path: 'name',
            },
            expect.objectContaining({
              code: 'invalid_type',
              path: 'age',
            }),
          ],
          success: false,
        })
      })

      it('should throw them in Http400ValidationFailure from parse', () => {
        // When:
        const call = (): User => Schema.parse({
          of: User,
          value: { age: 'old' },
        })

        // Then:
        expect(call).toThrow(expect.objectContaining({
          args: {
            issues: [
              expect.objectContaining({ path: 'name' }),
              expect.objectContaining({ path: 'age' }),
            ],
          },
          message: 'User is invalid',
          method: 'parse',
          sender: 'Schema',
        }))
        expect(call).toThrow(Http400ValidationFailure)
      })

    })

    describe('when the input is not an object', () => {

      it.each<[string, unknown]>([
        ['null', null],
        ['array', []],
        ['string', 'text'],
        ['undefined', undefined],
      ])('should report it for %s', (kind, value) => {
        expect(Schema.safeParse({
          of: User,
          value,
        })).toEqual({
          issues: [{
            code: 'invalid_type',
            message: `Invalid input: expected object, received ${ kind }`,
            path: '',
          }],
          success: false,
        })
      })

    })

  })

})
