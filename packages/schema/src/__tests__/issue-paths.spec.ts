import { describe, expect, it } from 'vitest'

import {
  Field,
  FieldAlias,
  Schema,
} from '..'

class Inner {

  @Field.Int({ alias: 'the_count' })
  count: number

}

class Outer {

  @Field.Date({ alias: 'other_date' })
  last_used_at: Date

  @Field.Object({
    alias: 'the_inner',
    of: Inner,
    optional: true,
  })
  inner?: Inner

  @Field.Array({
    alias: 'the_ids',
    of: Field.Int(),
    optional: true,
  })
  ids?: number[]

}

class Grant {

  @Field.Date()
  revoked_at: Date

}

describe('the path of an issue', () => {

  const NOW = '2026-12-03T00:00:00.000Z'

  describe('happy path', () => {

    describe('when an aliased field fails', () => {

      it('should name it by its alias', () => {
        // When:
        const result = Schema.safeParse({
          of: Outer,
          value: {},
        })

        // Then:
        expect(result).toEqual({
          issues: [expect.objectContaining({
            code: 'required',
            path: 'other_date',
          })],
          success: false,
        })
      })

    })

    describe('when a nested field fails', () => {

      it('should join the aliases of the field and its holder', () => {
        // When:
        const result = Schema.safeParse({
          of: Outer,
          value: {
            other_date: NOW,
            the_inner: { the_count: 'many' },
          },
        })

        // Then:
        expect(result).toEqual({
          issues: [expect.objectContaining({ path: 'the_inner.the_count' })],
          success: false,
        })
      })

    })

    describe('when an item fails', () => {

      it('should index it under the array\'s alias', () => {
        // When:
        const result = Schema.safeParse({
          of: Outer,
          value: {
            other_date: NOW,
            the_ids: [1, 'two'],
          },
        })

        // Then:
        expect(result).toEqual({
          issues: [expect.objectContaining({ path: 'the_ids[1]' })],
          success: false,
        })
      })

    })

    describe('when the class is aliased by a rule', () => {

      it('should name the field by the rule\'s key', () => {
        // When:
        const result = Schema.safeParse({
          of: Schema.Aliased({
            alias: FieldAlias.CamelCase,
            of: Grant,
          }),
          value: {},
        })

        // Then:
        expect(result).toEqual({
          issues: [expect.objectContaining({ path: 'revokedAt' })],
          success: false,
        })
      })

    })

    describe('when read through Schema.standard', () => {

      it('should give the aliases as path segments', () => {
        // When:
        const result = Schema.standard({ of: Outer })['~standard'].validate({
          other_date: NOW,
          the_inner: { the_count: 'many' },
        })

        // Then:
        expect(result).toEqual({
          issues: [expect.objectContaining({ path: ['the_inner', 'the_count'] })],
        })
      })

    })

  })

  describe('edge cases', () => {

    describe('when a field has no alias', () => {

      it('should name it by its property', () => {
        // When:
        const result = Schema.safeParse({
          of: Grant,
          value: {},
        })

        // Then:
        expect(result).toEqual({
          issues: [expect.objectContaining({ path: 'revoked_at' })],
          success: false,
        })
      })

    })

  })

})
