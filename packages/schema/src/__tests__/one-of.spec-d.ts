import { describe, expectTypeOf, it } from 'vitest'

import { Field, FieldDecorator, Schema } from '..'

class CardPayment {

  @Field.Enum({ of: ['card'] })
  kind: 'card'

  @Field.String()
  card_token: string

}

class BankPayment {

  @Field.Enum({ of: ['bank'] })
  kind: 'bank'

  @Field.String()
  iban: string

}

describe('Field.OneOf', () => {

  it('should infer the union of its classes\' instances, lazy ones included', () => {
    expectTypeOf(Field.OneOf({ by: 'kind', of: { bank: BankPayment, card: CardPayment } }))
      .toEqualTypeOf<FieldDecorator<BankPayment | CardPayment>>()
    expectTypeOf(Field.OneOf({ by: 'kind', of: { bank: () => BankPayment, card: CardPayment } }))
      .toEqualTypeOf<FieldDecorator<BankPayment | CardPayment>>()
    expectTypeOf(Field.Array({ of: Field.OneOf({ by: 'kind', of: { bank: BankPayment, card: CardPayment } }) }))
      .toEqualTypeOf<FieldDecorator<(BankPayment | CardPayment)[]>>()
  })

  it('should give a value its by key narrows', () => {
    class Order {

      @Field.OneOf({ by: 'kind', of: { bank: BankPayment, card: CardPayment } })
      payment: BankPayment | CardPayment

    }

    const { payment } = Schema.parse({ of: Order, value: {} })

    if (payment.kind === 'card') expectTypeOf(payment).toEqualTypeOf<CardPayment>()
    else expectTypeOf(payment).toEqualTypeOf<BankPayment>()
  })

  it('should take only classes or functions returning one in of, and a string as by', () => {
    // @ts-expect-error a field is no class
    Field.OneOf({ by: 'kind', of: { bank: Field.String() } })
    // @ts-expect-error by is a string
    Field.OneOf({ by: 1, of: { bank: BankPayment } })
  })

})
