import { TypeFailure } from '@ts-foundation/core/exceptions'
import { describe, expect, it } from 'vitest'

import {
  Field,
  FieldAlias,
  Schema,
} from '..'

class Account {

  @Field.String({ alias: FieldAlias.CamelCase })
  account_id: string

  @Field.String({ alias: FieldAlias.SnakeCase })
  displayName: string

  @Field.String({ alias: FieldAlias.KebabCase })
  request_id: string

  @Field.String({ alias: FieldAlias.UpperSnakeCase })
  dbHost: string

  @Field.String({ alias: 'given' })
  named: string

  @Field.String()
  plain: string

}

class Address {

  @Field.String({ alias: 'street_name' })
  street: string

}

class Customer {

  @Field.String({ alias: 'id' })
  customer_id: string

  @Field.Date()
  created_at: Date

  @Field.String({ optional: true })
  nick_name?: string

  @Field.Object({
    alias: 'home',
    of: Address,
  })
  home_address: Address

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

describe('Schema.Aliased', () => {

  describe('when a class is aliased by a rule', () => {

    it('should name every field by the rule, replacing the aliases it had', () => {
      // Given:
      const Api = Schema.Aliased({
        alias: FieldAlias.CamelCase,
        of: Customer,
      })

      // When:
      const result = Schema.parse({
        of: Api,
        value: {
          createdAt: '2026-01-02T03:04:05.000Z',
          customerId: 'c1',
          homeAddress: { street_name: 'Main' },
          id: 'ignored',
        },
      })

      // Then:
      expect(result).toEqual({
        created_at: new Date('2026-01-02T03:04:05.000Z'),
        customer_id: 'c1',
        home_address: { street: 'Main' },
      })
    })

    it('should encode an instance of the source class under the rule\'s keys, a nested class keeping its own', () => {
      // Given:
      const customer = Schema.parse({
        of: Customer,
        value: {
          created_at: '2026-01-02T03:04:05.000Z',
          home: { street_name: 'Main' },
          id: 'c1',
          nick_name: 'Cee',
        },
      })

      // When:
      const result = Schema.encode({
        of: Schema.Aliased({
          alias: FieldAlias.KebabCase,
          of: Customer,
        }),
        value: customer,
      })

      // Then:
      expect(result).toEqual({
        'created-at': '2026-01-02T03:04:05.000Z',
        'customer-id': 'c1',
        'home-address': { street_name: 'Main' },
        'nick-name': 'Cee',
      })
    })

    it('should name the class after its source', () => {
      // When:
      const Api = Schema.Aliased({
        alias: FieldAlias.SnakeCase,
        of: Customer,
      })

      // Then:
      expect(Api.name).toBe('Aliased<Customer>')
    })

    it('should leave the source class as it was', () => {
      // Given:
      Schema.Aliased({
        alias: FieldAlias.UpperSnakeCase,
        of: Customer,
      })

      // When:
      const aliases = Schema
        .describe({ of: Customer })
        .map(({ options }) => options.alias)

      // Then:
      expect(aliases).toEqual(['id', undefined, undefined, 'home'])
    })

  })

  describe('when a class extends an aliased class', () => {

    it('should read its source\'s fields by the rule and its own as declared', () => {
      // Given:
      class CustomerApi extends Schema.Aliased({
        alias: FieldAlias.CamelCase,
        of: Customer,
      }) {

        @Field.Int({ alias: 'visit_count' })
        visits: number

      }

      // When:
      const result = Schema.parse({
        of: CustomerApi,
        value: {
          createdAt: '2026-01-02T03:04:05.000Z',
          customerId: 'c1',
          homeAddress: { street_name: 'Main' },
          visit_count: '3',
        },
      })

      // Then:
      expect(result).toBeInstanceOf(CustomerApi)
      expect(result).toEqual({
        created_at: new Date('2026-01-02T03:04:05.000Z'),
        customer_id: 'c1',
        home_address: { street: 'Main' },
        visits: 3,
      })
    })

    it('should encode its instance under the same keys, as its own class', () => {
      // Given:
      class CustomerApi extends Schema.Aliased({
        alias: FieldAlias.CamelCase,
        of: Customer,
      }) {}

      const customer = Schema.parse({
        of: CustomerApi,
        value: {
          createdAt: '2026-01-02T03:04:05.000Z',
          customerId: 'c1',
          homeAddress: { street_name: 'Main' },
        },
      })

      // When:
      const result = Schema.encode({ value: customer })

      // Then:
      expect(result).toEqual({
        createdAt: '2026-01-02T03:04:05.000Z',
        customerId: 'c1',
        homeAddress: { street_name: 'Main' },
      })
    })

  })

  describe('when it takes no rule', () => {

    it.each<[string, unknown]>([
      ['a string', 'customerId'],
      ['a symbol that is no rule', Symbol('other')],
    ])('should throw TypeFailure for %s', (_case, alias) => {
      expect(() => Reflect.apply(Schema.Aliased, undefined, [{
        alias,
        of: Customer,
      }])).toThrow(TypeFailure)
    })

    it('should say it takes a FieldAlias rule, not a string', () => {
      expect(() => Reflect.apply(Schema.Aliased, undefined, [{
        alias: 'customerId',
        of: Customer,
      }])).toThrow('Schema.Aliased takes a FieldAlias as alias')
    })

    it('should throw TypeFailure for an of that is no class', () => {
      expect(() => Reflect.apply(Schema.Aliased, undefined, [{
        alias: FieldAlias.CamelCase,
        of: 'Customer',
      }])).toThrow(TypeFailure)
    })

  })

})
