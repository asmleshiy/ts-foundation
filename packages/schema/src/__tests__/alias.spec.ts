import { TypeFailure } from '@ts-foundation/core/exceptions'
import { describe, expect, it } from 'vitest'

import {
  Field,
  FieldAlias,
  Schema,
} from '..'

class Account {

  @Field.String({ alias: FieldAlias.CamelCase }) account_id: string

  @Field.String({ alias: FieldAlias.SnakeCase }) displayName: string

  @Field.String({ alias: FieldAlias.KebabCase }) request_id: string

  @Field.String({ alias: FieldAlias.UpperSnakeCase }) dbHost: string

  @Field.String({ alias: 'given' }) named: string

  @Field.String() plain: string

}

const INPUT = {
  DB_HOST: 'db',
  accountId: 'a1',
  display_name: 'Ann',
  given: 'g',
  plain: 'p',
  'request-id': 'r1',
}

describe('FieldAlias', () => {

  describe('when a field takes a rule as its alias', () => {

    it('should read the input key the rule makes of the property name', () => {
      // When:
      const result = Schema.parse({
        of: Account,
        value: INPUT,
      })

      // Then:
      expect(result).toEqual({
        account_id: 'a1',
        dbHost: 'db',
        displayName: 'Ann',
        named: 'g',
        plain: 'p',
        request_id: 'r1',
      })
    })

    it('should write the same keys back', () => {
      // Given:
      const account = Schema.parse({
        of: Account,
        value: INPUT,
      })

      // When:
      const result = Schema.encode({ value: account })

      // Then:
      expect(result).toEqual(INPUT)
    })

    it('should show the resolved alias to describe and json', () => {
      // When:
      const aliases = Schema
        .describe({ of: Account })
        .map(({ options }) => options.alias)

      // Then:
      expect(aliases).toEqual(['accountId', 'display_name', 'request-id', 'DB_HOST', 'given', undefined])
      expect(Object.keys(Schema.json({ of: Account }).properties as object)).toEqual([
        'accountId',
        'display_name',
        'request-id',
        'DB_HOST',
        'given',
        'plain',
      ])
    })

  })

  describe('when a field takes a symbol that is no rule', () => {

    it('should throw TypeFailure', () => {
      // When:
      const decorator = Reflect.apply(Field.String, undefined, [{ alias: Symbol('other') }])

      const declare = (): unknown => {
        class Bad {

          @decorator key: string

        }

        return Bad
      }

      // Then:
      expect(declare).toThrow(new TypeFailure({ message: 'Field.String takes a string or a FieldAlias as alias' }))
    })

  })

})
