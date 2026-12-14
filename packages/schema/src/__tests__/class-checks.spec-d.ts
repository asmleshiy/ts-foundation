import { describe, expectTypeOf, it } from 'vitest'

import { Field, FieldInstance, Schema } from '..'

class Period {

  @Field.Date()
  date_from: Date

  @Field.Date({
    verify: (date_to, period) => {
      expectTypeOf(date_to).toEqualTypeOf<Date>()
      expectTypeOf(period).toEqualTypeOf<Readonly<Period>>()

      return date_to > period.date_from
    },
  })
  date_to: Date

  @Field.Int({
    optional: true,
    // @ts-expect-error no field named nights
    verify: (_value, { nights }) => nights !== undefined,
  })
  guests?: number

}

@Schema.Check({
  check: contact => {
    expectTypeOf(contact).toEqualTypeOf<Readonly<Contact>>()

    return Boolean(contact.email ?? contact.phone)
  },
})
class Contact {

  @Field.Email({ optional: true })
  email?: string

  @Field.String({ optional: true })
  phone?: string

}

describe('checks after every field', () => {

  it('should type the instance as the class, any for a field declared outside one', () => {
    expectTypeOf<FieldInstance<Period>>().toEqualTypeOf<Readonly<Period>>()
    expectTypeOf<FieldInstance>().toBeAny()
    expectTypeOf(Contact).toBeConstructibleWith()
  })

})
