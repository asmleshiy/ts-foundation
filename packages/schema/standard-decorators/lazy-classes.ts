/**
 * Compiled with standard decorators (`experimentalDecorators: false`) by `pnpm typecheck`; the rest of the repo
 * compiles with legacy ones, which apply decorators after the class is defined.
 */
import { Field } from '@ts-foundation/schema'

export class Category {

  @Field.String()
  name: string

  @Field.Array({ of: () => Category })
  children: Category[]

  @Field.Object({ of: () => Owner, optional: true })
  owner?: Owner

}

export class Owner {

  @Field.String()
  name: string

  @Field.Record({ of: () => Category })
  categories: Record<string, Category>

}

export class Eager {

  // @ts-expect-error a class read while it is being defined: TS2449, the reason for `of: () => Eager`
  @Field.Array({ of: Eager })
  children: Eager[]

}

export class Mistyped {

  // @ts-expect-error the field holds owners, `of` gives categories
  @Field.Array({ of: () => Category })
  owners: Owner[]

}

export class CardPayment {

  @Field.Enum({ of: ['card'] })
  kind: 'card'

}

export class BankPayment {

  @Field.Enum({ of: ['bank'] })
  kind: 'bank'

}

export class Order {

  // `CashPayment` is declared below: a function is the only way to name it here
  @Field.OneOf({ by: 'kind', of: { bank: BankPayment, cash: () => CashPayment } })
  payment: BankPayment | CashPayment

  // @ts-expect-error the field holds categories, `of` gives payments
  @Field.OneOf({ by: 'kind', of: { bank: BankPayment, card: CardPayment } })
  refund: Category

}

export class CashPayment {

  @Field.Enum({ of: ['cash'] })
  kind: 'cash'

}
