import { TypeFailure } from '@ts-foundation/core/exceptions'
import { describe, expect, it } from 'vitest'

import { Field, Schema } from '..'

class User {

  @Field.Uuid()
  id: string

  @Field.String()
  name: string

  @Field.Int({ min: 0 })
  age: number

  greet (): string {
    return `hi ${ this.name }`
  }

}

class Contact {

  @Field.Email()
  email: string

  @Field.String()
  name: string

}

const ID = '6f1c2a9e-2b8f-4d0e-9a51-3c7e5f2d8b10'

describe('the mapped classes', () => {

  describe('Schema.Omit', () => {

    it('should leave the keys out, so a subclass can declare them anew', () => {
      // Given:
      class ApiUser extends Schema.Omit({
        keys: ['id'],
        of: User,
      }) {

        @Field.Int()
        id: number

      }

      // When:
      const result = Schema.parse({
        of: ApiUser,
        value: {
          age: 3,
          id: '7',
          name: 'Ann',
        },
      })

      // Then:
      expect(result).toEqual({
        age: 3,
        id: 7,
        name: 'Ann',
      })
      expect(Object.keys(result)).toEqual(['name', 'age', 'id'])
    })

    it('should be named after its source', () => {
      expect(Schema.Omit({
        keys: ['id'],
        of: User,
      }).name).toBe('Omit<User>')
    })

  })

  describe('Schema.Pick', () => {

    it('should keep only the keys, in the source\'s order', () => {
      // Given:
      const UserRef = Schema.Pick({
        keys: ['name', 'id'],
        of: User,
      })

      // When:
      const result = Schema.parse({
        of: UserRef,
        value: {
          age: 3,
          id: ID,
          name: 'Ann',
        },
      })

      // Then:
      expect(Object.keys(result)).toEqual(['id', 'name'])
      expect(UserRef.name).toBe('Pick<User>')
    })

  })

  describe('Schema.Partial', () => {

    it('should make every field optional and keep the rules of the given ones', () => {
      // Given:
      const UserPatch = Schema.Partial({ of: User })

      // When:
      const empty = Schema.safeParse({
        of: UserPatch,
        value: {},
      })
      const invalid = Schema.safeParse({
        of: UserPatch,
        value: { age: -1 },
      })

      // Then:
      expect(empty).toEqual({
        success: true,
        value: {},
      })
      expect(invalid).toEqual({
        issues: [expect.objectContaining({ path: 'age' })],
        success: false,
      })
      expect(UserPatch.name).toBe('Partial<User>')
    })

    it('should leave its source as it is', () => {
      expect(Schema.safeParse({
        of: User,
        value: {},
      }).success).toBe(false)
    })

  })

  describe('Schema.Merge', () => {

    it('should join the fields, a later class winning in place on a shared one', () => {
      // Given:
      const Customer = Schema.Merge({ of: [User, Contact] })

      // When:
      const result = Schema.safeParse({
        of: Customer,
        value: {
          age: 3,
          email: 'ann@example.com',
          id: ID,
          name: 7,
        },
      })

      // Then:
      expect(result).toEqual({
        issues: [expect.objectContaining({
          code: 'invalid_type',
          path: 'name',
        })],
        success: false,
      })
      expect(Customer.name).toBe('Merge<User, Contact>')
    })

    it('should keep the first class\'s order', () => {
      expect(Object.keys(Schema.parse({
        of: Schema.Merge({ of: [User, Contact] }),
        value: {
          age: 3,
          email: 'ann@example.com',
          id: ID,
          name: 'Ann',
        },
      }))).toEqual(['id', 'name', 'age', 'email'])
    })

  })

  describe('a mapped class', () => {

    it('should copy fields, not methods or the prototype', () => {
      // When:
      const result = Schema.parse({
        of: Schema.Partial({ of: User }),
        value: {},
      })

      // Then:
      expect(result).not.toBeInstanceOf(User)
      expect('greet' in result).toBe(false)
    })

  })

  describe('error paths', () => {

    it.each<[string, () => unknown]>([
      ['Omit with a key that is no field', () => Schema.Omit({
        keys: ['greet' as never],
        of: User,
      })],
      ['Pick with a key that is no field', () => Schema.Pick({
        keys: ['nope' as never],
        of: User,
      })],
      ['Partial of a field', () => Reflect.apply(Schema.Partial, undefined, [{ of: Field.String() }])],
      ['Merge of nothing', () => Schema.Merge({ of: [] })],
      ['Merge of something that is no list', () => Reflect.apply(Schema.Merge, undefined, [{ of: 'User' }])],
      ['Merge holding something that is no class', () => Reflect.apply(Schema.Merge, undefined, [{ of: [User, 'x'] }])],
    ])('should throw TypeFailure for %s', (_case, call) => {
      expect(call).toThrow(TypeFailure)
    })

  })

})
