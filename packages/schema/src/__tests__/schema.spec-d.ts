import { ValidationFailure } from '@ts-foundation/core/exceptions'
import { describe, expectTypeOf, it } from 'vitest'

import { Field, Schema } from '..'

class UserInputFailure extends ValidationFailure {}

declare const numberField: ClassFieldDecoratorContext<object, number>
declare const optionalNumberField: ClassFieldDecoratorContext<object, number | undefined>
declare const stringField: ClassFieldDecoratorContext<object, string>
declare const anyField: ClassFieldDecoratorContext<object, { any: unknown }>

class User {

  @Field.String()
  name: string

}

describe('Field', () => {

  it('should take in the standard form only fields of its type', () => {
    expectTypeOf(Field.Int()).toBeCallableWith(undefined, numberField)
    expectTypeOf(Field.Int()).toBeCallableWith(undefined, optionalNumberField)
    expectTypeOf(Field.Allow()).toBeCallableWith(undefined, anyField)

    // @ts-expect-error an Int field holds a number
    Field.Int()(undefined, stringField)
  })

  it('should type the options with the field\'s type', () => {
    expectTypeOf(Field.Int).toBeCallableWith({ default: 1 })

    // @ts-expect-error a default of an Int field is a number
    Field.Int({ default: 'one' })
  })

})

describe('Schema', () => {

  it('should return an instance of the class', () => {
    expectTypeOf(Schema.parse({
      of: User,
      value: {},
    })).toEqualTypeOf<User>()
  })

  it('should take a failure class as exception on parse only', () => {
    expectTypeOf(Schema.parse({
      exception: UserInputFailure,
      of: User,
      value: {},
    })).toEqualTypeOf<User>()

    Schema.parse({
      // @ts-expect-error an Error is no failure class built from the library's failure args
      exception: Error,
      of: User,
      value: {},
    })

    Schema.safeParse({
      // @ts-expect-error safeParse returns its issues and takes no exception
      exception: UserInputFailure,
      of: User,
      value: {},
    })
  })

})
