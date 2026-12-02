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

import {
  Field,
  FieldAlias,
  Schema,
} from '..'

import { holderOf } from './holder'

class Session {

  @Field.String({
    alias: 'user_role',
    optional: true,
  })
  role?: string

  @Field.Date({
    alias: 'other_date',
    optional: true,
    when: q => q.role !== undefined,
  })
  last_used_at?: Date

}

class Grant {

  @Field.Date({ optional: true })
  revoked_at?: Date

  @Field.String({
    optional: true,
    when: q => q.revoked_at === undefined,
  })
  scope?: string

}

describe('the input of when and check', () => {

  let role: string
  let scope: string
  let date: string

  beforeEach(() => {
    role = faker.word.noun()
    scope = faker.word.noun()
    date = faker.date.past().toISOString()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('happy path', () => {

    describe('when another field has an alias', () => {

      it('should read it by its property name', () => {
        // When: the role is sent under its alias
        const result = Schema.parse({
          of: Session,
          value: {
            other_date: date,
            user_role: role,
          },
        })

        // Then:
        expect(result).toEqual({
          last_used_at: new Date(date),
          role,
        })
      })

      it('should skip the field when the other field is not sent', () => {
        // When:
        const result = Schema.parse({
          of: Session,
          value: { other_date: date },
        })

        // Then:
        expect(result).not.toHaveProperty('last_used_at')
      })

    })

    describe('when the field has an alias', () => {

      it('should give the field\'s value under its property name', () => {
        // Given:
        const when = vi.fn().mockReturnValue(true)

        class Aliased {

          @Field.String({
            alias: 'given',
            when,
          })
          named: string

        }

        // When:
        Schema.parse({
          of: Aliased,
          value: { given: role },
        })

        // Then:
        expect(when).toHaveBeenCalledExactlyOnceWith({ named: role })
      })

    })

    describe('when the class is aliased by a rule', () => {

      it('should read the property names, not the aliases', () => {
        // Given: a class whose input keys are camel case
        const Api = Schema.Aliased({
          alias: FieldAlias.CamelCase,
          of: Grant,
        })

        // When: the revoked date is sent under its camel case key
        const result = Schema.parse({
          of: Api,
          value: {
            revokedAt: date,
            scope,
          },
        })

        // Then: when reads revoked_at, so scope is skipped
        expect(result).toEqual({ revoked_at: new Date(date) })
      })

    })

    describe('when check is given', () => {

      let check: Mock

      beforeEach(() => {
        check = vi.fn().mockReturnValue(true)
      })

      it('should give the input by property name', () => {
        // Given:
        class Checked {

          @Field.String({ alias: 'user_role' })
          role: string

          @Field.String({
            alias: 'the_scope',
            check,
          })
          scope: string

        }

        // When:
        Schema.parse({
          of: Checked,
          value: {
            the_scope: scope,
            user_role: role,
          },
        })

        // Then:
        expect(check).toHaveBeenCalledExactlyOnceWith(scope, {
          role,
          scope,
        })
      })

      it('should give an element\'s check the input of the class holding its field', () => {
        // Given:
        class Listed {

          @Field.Array({
            alias: 'the_scopes',
            of: Field.String({ check }),
          })
          scopes: string[]

        }

        // When:
        Schema.parse({
          of: Listed,
          value: { the_scopes: [scope] },
        })

        // Then:
        expect(check).toHaveBeenCalledExactlyOnceWith(scope, { scopes: [scope] })
      })

    })

  })

  describe('edge cases', () => {

    describe('when the input holds a key no field reads', () => {

      it('should leave it out', () => {
        // Given:
        const when = vi.fn().mockReturnValue(true)

        class Single {

          @Field.String({ when })
          value: string

        }

        // When:
        Schema.safeParse({
          of: Single,
          value: {
            extra: role,
            value: scope,
          },
        })

        // Then:
        expect(when).toHaveBeenCalledExactlyOnceWith({ value: scope })
      })

    })

    describe('when a field is not sent', () => {

      it('should leave its key out', () => {
        // Given:
        const when = vi.fn().mockReturnValue(false)

        // When:
        Schema.safeParse({
          of: holderOf(Field.String({ when })),
          value: {},
        })

        // Then:
        expect(when).toHaveBeenCalledExactlyOnceWith({})
      })

    })

    describe('when several fields read the input', () => {

      it('should give them one frozen object', () => {
        // Given:
        const first = vi.fn().mockReturnValue(true)
        const second = vi.fn().mockReturnValue(true)

        class Pair {

          @Field.String({ when: first })
          a: string

          @Field.String({ when: second })
          b: string

        }

        // When:
        Schema.parse({
          of: Pair,
          value: {
            a: role,
            b: scope,
          },
        })

        // Then:
        expect(first.mock.calls[0]?.[0]).toBe(second.mock.calls[0]?.[0])
        expect(Object.isFrozen(first.mock.calls[0]?.[0])).toBe(true)
      })

    })

  })

})
