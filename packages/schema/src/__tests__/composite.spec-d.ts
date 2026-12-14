import { describe, expectTypeOf, it } from 'vitest'
import { z } from 'zod'

import {
  Field,
  FieldDecorator,
  Schema,
} from '..'

enum Role {
  Admin = 'admin',
  User = 'user'
}

class Address {

  @Field.String()
  city: string

}

class User {

  @Field.Uuid()
  id: string

  @Field.String()
  name: string

  greet (): string {
    return this.name
  }

}

class Contact {

  @Field.Email()
  email: string

  @Field.Int()
  name: number

}

describe('the composite fields', () => {

  it('should infer their types from of', () => {
    expectTypeOf(Field.Array({ of: Field.Uuid() })).toEqualTypeOf<FieldDecorator<string[]>>()
    expectTypeOf(Field.Array({ of: Address })).toEqualTypeOf<FieldDecorator<Address[]>>()
    expectTypeOf(Field.Object({ of: Address })).toEqualTypeOf<FieldDecorator<Address>>()
    expectTypeOf(Field.Enum({ of: Role })).toExtend<FieldDecorator<Role>>()
    expectTypeOf(Field.Enum({ of: ['a', 'b'] })).toEqualTypeOf<FieldDecorator<'a' | 'b'>>()
    expectTypeOf(Field.Record({ of: Field.Int() })).toEqualTypeOf<FieldDecorator<Record<string, number>>>()
    expectTypeOf(Field.Record({
      key: Field.Enum({ of: Role }),
      of: Address,
    })).toEqualTypeOf<FieldDecorator<Record<Role, Address>>>()
    expectTypeOf(Field.Json({ of: Field.Array({ of: Field.Int() }) })).toEqualTypeOf<FieldDecorator<number[]>>()
    expectTypeOf(Field.Schema({ schema: z.string().transform(text => text.length) })).toEqualTypeOf<FieldDecorator<number>>()
  })

  it('should type default with the field\'s type', () => {
    Field.Enum({
      // @ts-expect-error the default of an Enum field is one of its values
      default: 'other',
      of: Role,
    })

    expectTypeOf(Field.Enum).toBeCallableWith({
      default: Role.Admin,
      of: Role,
    })
  })

})

describe('the mapped classes', () => {

  it('should hold the data fields their source gives', () => {
    expectTypeOf(new (Schema.Omit({
      keys: ['id'],
      of: User,
    }))()).toEqualTypeOf<{ name: string }>()
    expectTypeOf(new (Schema.Pick({
      keys: ['id'],
      of: User,
    }))()).toEqualTypeOf<{ id: string }>()
    expectTypeOf(new (Schema.Partial({ of: User }))()).toEqualTypeOf<{
      id?: string
      name?: string
    }>()
  })

  it('should let a later class win in Merge', () => {
    expectTypeOf(new (Schema.Merge({ of: [User, Contact] }))()).toEqualTypeOf<{
      email: string
      id: string
      name: number
    }>()
  })

  it('should keep the keys of a Pick or Omit written inline in Merge', () => {
    expectTypeOf(new (Schema.Merge({
      of: [
        Schema.Pick({
          keys: ['id'],
          of: User,
        }),
        Schema.Omit({
          keys: ['name'],
          of: Contact,
        }),
      ],
    }))()).toEqualTypeOf<{
      email: string
      id: string
    }>()
  })

  it('should take only data fields as keys', () => {
    Schema.Omit({
      // @ts-expect-error greet is a method
      keys: ['greet'],
      of: User,
    })

    expectTypeOf(Schema.Omit({
      keys: ['name'],
      of: User,
    })).toBeConstructibleWith()
  })

})

describe('Schema.parse', () => {

  it('should return what a Standard Schema gives', () => {
    expectTypeOf(Schema.parse({
      of: z.object({ n: z.number() }),
      value: {},
    })).toEqualTypeOf<{ n: number }>()
  })

})
