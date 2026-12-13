/**
 * Compiled with standard decorators by `pnpm typecheck`: `verify` and `Schema.Check` read the class decorated, typed.
 */
import { Field, Schema } from '@ts-foundation/schema'

export class Period {

  @Field.Date()
  date_from: Date

  @Field.Date({ verify: (date_to, { date_from }) => date_to > date_from || 'date_to must be after date_from' })
  date_to: Date

  @Field.Int({
    optional: true,
    // @ts-expect-error no field named nights
    verify: (_value, { nights }) => nights !== undefined,
  })
  guests?: number

}

@Schema.Check({ check: ({ email, phone }) => Boolean(email ?? phone) || 'An email or a phone is required' })
export class Contact {

  @Field.Email({ optional: true })
  email?: string

  @Field.String({ optional: true })
  phone?: string

}

// @ts-expect-error no field named fax
@Schema.Check({ check: ({ fax }) => fax !== undefined })
export class Mistyped {

  @Field.String({ optional: true })
  phone?: string

}
