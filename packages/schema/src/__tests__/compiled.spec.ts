import { describe, expect, it } from 'vitest'

import {
  Field,
  FieldDecorator,
  Schema,
} from '..'

import { parsed } from './holder'

class Address {

  @Field.String()
  city: string

}

const TYPE_ISSUE = {
  code: 'invalid_type',
  message: 'Invalid input: expected string, received number',
}

describe('class checks', () => {

  describe('when one class is checked from several places', () => {

    it('should report its issue under the class\'s own key at the top level', () => {
      expect(Schema.safeParse({
        of: Address,
        value: { city: 1 },
      })).toEqual({
        issues: [{
          ...TYPE_ISSUE,
          path: 'city',
        }],
        success: false,
      })
    })

    it.each<[string, FieldDecorator<any>, unknown, string]>([
      ['a Field.Object', Field.Object({ of: Address }), { city: 1 }, 'value.city'],
      ['a Field.Array', Field.Array({ of: Address }), [{ city: 'Kyiv' }, { city: 1 }], 'value[1].city'],
      ['a Field.Record', Field.Record({ of: Address }), { home: { city: 1 } }, 'value.home.city'],
      ['a Field.Json', Field.Json({ of: Address }), '{"city":1}', 'value.city'],
    ])('should report its issue under the path of %s', (_case, field, value, path) => {
      expect(parsed(field, value)).toEqual({
        issues: [{
          ...TYPE_ISSUE,
          path,
        }],
        success: false,
      })
    })

    it('should report its issue as path segments through Schema.standard', () => {
      // Given:
      const sut = Schema.standard({ of: Address })

      // When:
      const result = sut['~standard'].validate({ city: 1 })

      // Then:
      expect(result).toEqual({
        issues: [{
          ...TYPE_ISSUE,
          path: ['city'],
        }],
      })
    })

    it('should give the same result each time it is checked', () => {
      // Given:
      const first = parsed(Field.Array({ of: Address }), [{ city: 'Kyiv' }])

      // When:
      const second = parsed(Field.Array({ of: Address }), [{ city: 'Kyiv' }])

      // Then:
      expect(second).toEqual(first)
      expect(second).toEqual({
        success: true,
        value: { value: [expect.any(Address)] },
      })
    })

  })

  describe('when a key starts with a bracket', () => {

    it('should join it as a key, not as an index', () => {
      expect(parsed(Field.Record({ of: Field.Int() }), { '[x]': 'a' })).toEqual({
        issues: [expect.objectContaining({ path: 'value.[x]' })],
        success: false,
      })
    })

  })

})
