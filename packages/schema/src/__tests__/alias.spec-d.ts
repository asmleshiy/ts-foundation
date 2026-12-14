import { describe, expectTypeOf, it } from 'vitest'

import {
  Field,
  FieldAlias,
  Schema,
} from '..'

class Address {

  @Field.String()
  street: string

}

class Customer {

  @Field.String()
  customer_id: string

  @Field.Date()
  created_at: Date

  @Field.String({ optional: true })
  nick_name?: string

  @Field.Array({ of: Field.Date() })
  visits: Date[]

  @Field.Object({ of: Address })
  home_address: Address

}

declare const customer: Customer

describe('Schema.encode of an aliased class', () => {

  it('should type its keys by the rule', () => {
    expectTypeOf(Schema.encode({
      of: Schema.Aliased({
        alias: FieldAlias.CamelCase,
        of: Customer,
      }),
      value: customer,
    })).toEqualTypeOf<{
      createdAt: string
      customerId: string
      homeAddress: unknown
      nickName?: string
      visits: string[]
    }>()
  })

  it('should compute each rule', () => {
    expectTypeOf(Schema.encode({
      of: Schema.Aliased({
        alias: FieldAlias.KebabCase,
        of: Customer,
      }),
      value: customer,
    })).toHaveProperty('customer-id')
    expectTypeOf(Schema.encode({
      of: Schema.Aliased({
        alias: FieldAlias.SnakeCase,
        of: Customer,
      }),
      value: customer,
    })).toHaveProperty('customer_id')
    expectTypeOf(Schema.encode({
      of: Schema.Aliased({
        alias: FieldAlias.UpperSnakeCase,
        of: Customer,
      }),
      value: customer,
    })).toHaveProperty('CUSTOMER_ID')
  })

  it('should give a result whose type can be named outside the package', () => {
    const encoded = Schema.encode({
      of: Schema.Aliased({
        alias: FieldAlias.CamelCase,
        of: Customer,
      }),
      value: customer,
    })

    expectTypeOf(encoded).toHaveProperty('customerId')
  })

  it('should keep Record<string, unknown> for any other class', () => {
    expectTypeOf(Schema.encode({ value: customer })).toEqualTypeOf<Record<string, unknown>>()
  })

})

describe('Schema.Aliased', () => {

  it('should keep the rule in the type of a class extending it', () => {
    class CustomerApi extends Schema.Aliased({
      alias: FieldAlias.CamelCase,
      of: Customer,
    }) {}

    expectTypeOf(Schema.encode({
      of: CustomerApi,
      value: customer,
    })).toEqualTypeOf<{
      createdAt: string
      customerId: string
      homeAddress: unknown
      nickName?: string
      visits: string[]
    }>()
    expectTypeOf(new CustomerApi()).toMatchTypeOf<Customer>()
  })

  it('should take a FieldAlias rule only', () => {
    // @ts-expect-error a string is no rule
    Schema.Aliased({ alias: 'customerId', of: Customer })
  })

  it('should make a class of the source\'s fields', () => {
    expectTypeOf(new (Schema.Aliased({
      alias: FieldAlias.CamelCase,
      of: Customer,
    }))()).toEqualTypeOf<Customer>()
  })

})
